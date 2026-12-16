const xss = require('xss');
const prisma = require('../db');
const { isWithinRange } = require('../utils/geofencing');
const { logAction } = require('../utils/logger');
const { getAttendanceDayStart, getAttendanceDayEnd, IST_OFFSET } = require('../utils/timezone');
const { withAttendanceLock, getAttendanceLockKey } = require('../utils/attendanceLock');

const MAX_OFFLINE_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_DRIFT_MS = 5 * 60 * 1000;

function resolvePunchTime(offlineTimestamp) {
  if (!offlineTimestamp) return { punchTime: new Date() };
  const parsed = new Date(offlineTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return { error: 'Invalid offlineTimestamp format' };
  }
  const now = Date.now();
  if (parsed.getTime() > now + MAX_FUTURE_DRIFT_MS) {
    return { error: 'Offline punch timestamp cannot be in the future' };
  }
  if (now - parsed.getTime() > MAX_OFFLINE_AGE_MS) {
    return { error: 'Offline punch timestamp exceeded 24-hour sync window' };
  }
  return { punchTime: parsed };
}

const checkIn = async (req, res) => {
  const { location, accuracy, photoUrl, offlineTimestamp } = req.body || {};
  const userId = req.user.id;

  const { punchTime, error: timeError } = resolvePunchTime(offlineTimestamp);
  if (timeError) {
    return res.status(400).json({ error: timeError });
  }

  try {
    const attendanceDayStart = getAttendanceDayStart(punchTime);
    const attendanceDayEnd = getAttendanceDayEnd(punchTime);

    // Geofencing & Office Timing Check
    const offices = await prisma.office.findMany({ where: { companyId: req.user.companyId } });
    if (offices.length === 0) {
      return res.status(403).json({ error: 'Verification failed due to location not defined, contact admin' });
    }

    const { inRange, lowPrecision, matchedOffice } = isWithinRange(location, offices, accuracy);
    const activeRadius = Math.round((matchedOffice || offices[0])?.radius || 100);

    if (lowPrecision) {
      return res.status(403).json({ error: 'Tactical Signal Interference: GPS accuracy too low. Please move to an open area and retry.' });
    }

    if (!inRange) {
      return res.status(403).json({ error: `Spatial Violation: You are outside the authorized office zone (${activeRadius}m).` });
    }

    // Status Determination (PRESENT vs LATE -> uses matched Office startTime IST)
    let status = 'PRESENT';
    const officeStartStr = (matchedOffice || offices[0])?.startTime || '09:00';
    const [startHStr, startMStr] = String(officeStartStr).split(':');
    const startH = parseInt(startHStr, 10);
    const startM = parseInt(startMStr, 10) || 0;
    const validH = Number.isFinite(startH) ? startH : 9;
    const validM = Number.isFinite(startM) ? startM : 0;

    const punchIst = new Date(punchTime.getTime() + IST_OFFSET);
    const cutoffIst = validH < 5
      ? new Date(Date.UTC(punchIst.getUTCFullYear(), punchIst.getUTCMonth(), punchIst.getUTCDate(), validH, validM, 0, 0))
      : new Date(attendanceDayStart.getTime() + IST_OFFSET);
    if (validH >= 5) {
      cutoffIst.setUTCHours(validH, validM, 0, 0);
    }
    const lateCutoff = new Date(cutoffIst.getTime() - IST_OFFSET);
    if (punchTime > lateCutoff) {
      status = 'LATE';
    }

    // Serialized per-user/per-day DB transaction guard against concurrent/duplicate check-ins
    const txResult = await withAttendanceLock(
      prisma,
      getAttendanceLockKey(userId, punchTime),
      async (tx) => {
        const activeSession = await tx.attendance.findFirst({
          where: { userId, checkOut: null }
        });
        if (activeSession) {
          return { errorStatus: 400, error: 'Active check-in session already exists. Please check out first.' };
        }

        const existing = await tx.attendance.findFirst({
          where: { userId, checkIn: { gte: attendanceDayStart, lt: attendanceDayEnd } },
          orderBy: { checkIn: 'asc' }
        });
        if (existing) {
          const isSystemAbsent = existing.status === 'ABSENT' && String(existing.notes || '').startsWith('SYSTEM_GEN:');
          if (offlineTimestamp && isSystemAbsent) {
            const updated = await tx.attendance.update({
              where: { id: existing.id },
              data: {
                checkIn: punchTime,
                checkOut: null,
                isAutoCheckout: false,
                checkInLocation: location,
                checkInAccuracy: accuracy !== undefined ? parseFloat(accuracy) : null,
                checkInIp: req.ip,
                photoUrl,
                status,
                notes: 'Offline Synced Punch'
              }
            });
            return { attendance: updated };
          }
          return { errorStatus: 400, error: 'Already checked in today' };
        }

        const attendance = await tx.attendance.create({
          data: {
            userId,
            companyId: req.user.companyId,
            checkIn: punchTime,
            checkInLocation: location,
            checkInAccuracy: accuracy !== undefined ? parseFloat(accuracy) : null,
            checkInIp: req.ip,
            photoUrl,
            status,
            ...(offlineTimestamp ? { notes: 'Offline Synced Punch' } : {})
          }
        });

        return { attendance };
      }
    );

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    await logAction({
      companyId: req.user.companyId,
      userId,
      action: 'ATTENDANCE_CHECKIN',
      details: `Coordinates: ${location} | Accuracy: ${accuracy || 'N/A'}m${offlineTimestamp ? ' | Offline' : ''}`,
      ip: req.ip
    });

    res.json(txResult.attendance);
  } catch (err) {
    console.error('Check-In Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const checkOut = async (req, res) => {
  const { location, accuracy, offlineTimestamp } = req.body || {};
  const userId = req.user.id;

  const { punchTime, error: timeError } = resolvePunchTime(offlineTimestamp);
  if (timeError) {
    return res.status(400).json({ error: timeError });
  }

  try {
    const offices = await prisma.office.findMany({ where: { companyId: req.user.companyId } });
    if (offices.length === 0) {
      return res.status(403).json({ error: 'Verification failed due to location not defined, contact admin' });
    }

    const { inRange, lowPrecision } = isWithinRange(location, offices, accuracy);
    const activeRadius = Math.round(offices[0]?.radius || 100);

    if (lowPrecision) {
      return res.status(403).json({ error: 'Tactical Signal Interference: GPS accuracy too low. Policy requires high-precision sessions.' });
    }

    if (!inRange) {
      return res.status(403).json({ error: `Spatial Violation: You are outside the authorized office zone (${activeRadius}m).` });
    }

    const txResult = await withAttendanceLock(prisma, `att-out:${userId}`, async (tx) => {
      const attendance = await tx.attendance.findFirst({
        where: { userId, checkOut: null },
        orderBy: { checkIn: 'desc' }
      });

      if (!attendance) {
        return { errorStatus: 400, error: 'No active check-in found' };
      }

      const effectiveCheckOut = punchTime < attendance.checkIn
        ? new Date(attendance.checkIn.getTime() + 1000)
        : punchTime;

      const updated = await tx.attendance.update({
        where: { id: attendance.id },
        data: {
          checkOut: effectiveCheckOut,
          checkOutLocation: location,
          checkOutAccuracy: accuracy !== undefined ? parseFloat(accuracy) : null
        }
      });

      return { updated };
    });

    if (txResult.errorStatus) {
      return res.status(txResult.errorStatus).json({ error: txResult.error });
    }

    res.json(txResult.updated);
  } catch (err) {
    console.error('Check-Out Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getStatus = async (req, res) => {
  const userId = req.user.id;
  try {
    let attendance = await prisma.attendance.findFirst({
      where: { userId, checkOut: null },
      orderBy: { checkIn: 'desc' }
    });

    if (!attendance) {
      const attendanceDayStart = getAttendanceDayStart(new Date());
      attendance = await prisma.attendance.findFirst({
        where: { userId, checkIn: { gte: attendanceDayStart } },
        orderBy: { checkIn: 'desc' }
      });
    }

    let shiftWindow = { startTime: '09:00', endTime: '18:00' };
    if (req.user.companyId) {
      const primaryOffice = await prisma.office.findFirst({
        where: { companyId: req.user.companyId },
        orderBy: { createdAt: 'asc' },
        select: { startTime: true, endTime: true }
      });
      if (primaryOffice) {
        shiftWindow = {
          startTime: primaryOffice.startTime || '09:00',
          endTime: primaryOffice.endTime || '18:00'
        };
      }
    }

    res.json(attendance ? { ...attendance, shiftWindow } : { message: 'Not checked in', shiftWindow });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const verifyLocation = async (req, res) => {
  const { location, accuracy } = req.body || {};

  try {
    const offices = await prisma.office.findMany({ where: { companyId: req.user.companyId } });
    if (offices.length === 0) {
      return res.status(403).json({
        inRange: false,
        error: 'Verification failed due to location not defined, contact admin'
      });
    }

    const { inRange, lowPrecision, matchedOffice } = isWithinRange(location, offices, accuracy);
    const radius = Math.round(matchedOffice?.radius || offices[0]?.radius || 100);
    res.json({ inRange, lowPrecision, radius });
  } catch (err) {
    res.status(500).json({ error: 'Spatial Verification Error' });
  }
};

const getHistory = async (req, res) => {
  const userId = req.user.id;
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Number.isNaN(parsedLimit) ? 50 : Math.min(Math.max(parsedLimit, 1), 500);

  try {
    const logs = await prisma.attendance.findMany({
      where: { userId },
      orderBy: { checkIn: 'desc' },
      take: limit
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch attendance history' });
  }
};

const logMissedCheckoutReason = async (req, res) => {
  const { attendanceId, reason } = req.body || {};
  const userId = req.user.id;
  const cleanReason = reason ? xss(String(reason).trim()) : '';

  if (!attendanceId || !cleanReason) {
    return res.status(400).json({ error: 'Missing attendanceId or reason' });
  }

  try {
    const record = await prisma.attendance.findFirst({
      where: { id: attendanceId, userId }
    });

    if (!record) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }

    const updatedNotes = record.notes
      ? `${record.notes} | Reason: ${cleanReason}`
      : `Reason: ${cleanReason}`;

    const updated = await prisma.attendance.update({
      where: { id: attendanceId },
      data: { notes: updatedNotes }
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to log missed checkout reason' });
  }
};

module.exports = { checkIn, checkOut, getStatus, verifyLocation, getHistory, logMissedCheckoutReason };
