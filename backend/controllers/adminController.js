const xss = require('xss');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { logAction } = require('../utils/logger');
const {
  getAttendanceDayStart,
  getAttendanceDayEnd,
  getISTDate,
  formatISTYMD,
  formatISTDisplayDate,
  formatISTTime
} = require('../utils/timezone');
const { withAttendanceLock, getAttendanceLockKey, findSameDayAttendance } = require('../utils/attendanceLock');

function resolveCompanyScope(req) {
  if (req.user.companyId) return req.user.companyId;
  if (req.user.role === 'SUPER_ADMIN' && req.query?.companyId) return req.query.companyId;
  return null;
}

function getUserBestStatusMap(records) {
  const best = {};
  records.forEach((a) => {
    const prev = best[a.userId];
    if (!prev || (a.status === 'PRESENT' && prev !== 'PRESENT')) {
      best[a.userId] = a.status;
    }
  });
  return best;
}

const IST_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

async function resolveLiveStatusMap(companyId, employees) {
  const now = new Date();
  const todayStart = getAttendanceDayStart(now);
  const todayEnd = getAttendanceDayEnd(now);
  const todayYMD = formatISTYMD(todayStart);
  const todayWeekday = IST_WEEKDAYS[getISTDate(todayStart).getUTCDay()].toLowerCase();

  const scopeFilter = companyId ? { companyId } : {};

  const [attendancesToday, holidays, approvedLeaves] = await Promise.all([
    prisma.attendance.findMany({
      where: { ...scopeFilter, checkIn: { gte: todayStart, lt: todayEnd } },
      orderBy: { checkIn: 'asc' },
      select: { userId: true, status: true, checkIn: true, checkOut: true, isAutoCheckout: true }
    }),
    prisma.companyNotice.findMany({
      where: { ...scopeFilter, type: 'HOLIDAY', active: true, scheduledDate: { not: null } },
      select: { companyId: true, scheduledDate: true }
    }),
    prisma.leaveRequest.findMany({
      where: { ...scopeFilter, status: 'APPROVED', startDate: { lt: todayEnd }, endDate: { gte: todayStart } },
      select: { userId: true }
    })
  ]);

  const holidayCompanyIds = new Set();
  holidays.forEach((h) => {
    if (h.scheduledDate && formatISTYMD(h.scheduledDate) === todayYMD) {
      holidayCompanyIds.add(h.companyId);
    }
  });

  const leaveUserIds = new Set(approvedLeaves.map((l) => l.userId));
  const bestLogByUser = {};
  attendancesToday.forEach((log) => {
    const prev = bestLogByUser[log.userId];
    if (!prev || (log.status === 'PRESENT' && prev.status !== 'PRESENT')) {
      bestLogByUser[log.userId] = log;
    }
  });

  const statusMap = {};
  employees.forEach((emp) => {
    if (emp.isActive === false) {
      statusMap[emp.id] = { status: 'INACTIVE', checkIn: null, checkOut: null };
      return;
    }
    const log = bestLogByUser[emp.id];
    if (log) {
      statusMap[emp.id] = {
        status: log.status,
        checkIn: log.checkIn,
        checkOut: log.isAutoCheckout ? null : log.checkOut
      };
      return;
    }
    if (leaveUserIds.has(emp.id)) {
      statusMap[emp.id] = { status: 'LEAVE', checkIn: null, checkOut: null };
      return;
    }
    if (emp.companyId && holidayCompanyIds.has(emp.companyId)) {
      statusMap[emp.id] = { status: 'HOLIDAY', checkIn: null, checkOut: null };
      return;
    }
    if ((emp.weeklyOff || 'Sunday').trim().toLowerCase() === todayWeekday) {
      statusMap[emp.id] = { status: 'WEEKLY_OFF', checkIn: null, checkOut: null };
      return;
    }
    statusMap[emp.id] = { status: 'ABSENT', checkIn: null, checkOut: null };
  });

  return statusMap;
}

const getAttendanceSummary = async (req, res) => {
  try {
    const companyId = resolveCompanyScope(req);
    const empWhere = companyId ? { role: 'EMPLOYEE', isActive: true, companyId } : { role: 'EMPLOYEE', isActive: true };
    const activeEmployees = await prisma.user.findMany({
      where: empWhere,
      select: { id: true, companyId: true, weeklyOff: true, isActive: true }
    });

    const liveMap = await resolveLiveStatusMap(companyId, activeEmployees);
    const statuses = Object.values(liveMap).map((v) => v.status);

    const totalEmployees = activeEmployees.length;
    const presentCount = statuses.filter((s) => s === 'PRESENT' || s === 'LATE').length;
    const leaveCount = statuses.filter((s) => s === 'LEAVE').length;
    const weeklyOffCount = statuses.filter((s) => s === 'WEEKLY_OFF' || s === 'HOLIDAY').length;
    const actualLateCount = statuses.filter((s) => s === 'LATE').length;
    const absentCount = statuses.filter((s) => s === 'ABSENT').length;

    res.json({
      totalEmployees,
      presentToday: presentCount,
      onLeaveToday: leaveCount,
      lateToday: actualLateCount,
      weeklyOffToday: weeklyOffCount,
      absentToday: absentCount,
      activeSectors: await prisma.sector.count({ where: companyId ? { companyId } : {} }),
      pendingRequests: await prisma.outLocationRequest.count({
        where: { ...(companyId ? { companyId } : {}), status: 'PENDING' }
      }),
      attendanceRate: totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getAllAttendance = async (req, res) => {
  const { range, start, end, userId, limit } = req.query;
  const companyId = resolveCompanyScope(req);

  try {
    let startDate = null;
    let endDate = getAttendanceDayEnd(new Date());

    if (range === 'today') {
      startDate = getAttendanceDayStart(new Date());
    } else if (range === 'weekly') {
      startDate = new Date(getAttendanceDayStart(new Date()).getTime() - 6 * 24 * 60 * 60 * 1000);
    } else if (range === 'monthly') {
      startDate = new Date(getAttendanceDayStart(new Date()).getTime() - 29 * 24 * 60 * 60 * 1000);
    } else if (range === 'yearly') {
      startDate = new Date(getAttendanceDayStart(new Date()).getTime() - 365 * 24 * 60 * 60 * 1000);
    } else if (range === 'custom' && start && end) {
      startDate = getAttendanceDayStart(new Date(`${start}T12:00:00+05:30`));
      endDate = getAttendanceDayEnd(new Date(`${end}T12:00:00+05:30`));
    }

    const where = companyId ? { companyId } : {};
    if (userId) where.userId = userId;
    if (startDate && !Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime())) {
      where.checkIn = { gte: startDate, lt: endDate };
    }

    const parsedLimit = parseInt(limit, 10);
    const takeCount = !Number.isNaN(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 2000) : range ? 2000 : 100;

    const logs = await prisma.attendance.findMany({
      where,
      include: {
        user: { select: { name: true, email: true, weeklyOff: true, sector: { select: { name: true } } } }
      },
      orderBy: { checkIn: 'desc' },
      take: takeCount
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const addEmployee = async (req, res) => {
  const { name, email, password, sectorId, mobileNumber, weeklyOff } = req.body || {};
  const companyId = req.user.companyId;

  if (!companyId) {
    return res.status(400).json({ error: 'Company context is required to add employees.' });
  }
  const cleanName = name ? xss(String(name).trim()) : '';
  const cleanEmail = email ? xss(String(email).trim().toLowerCase()) : '';
  const cleanPassword = String(password || '');

  if (!cleanName || !cleanEmail) {
    return res.status(400).json({ error: 'Employee name and email are required.' });
  }
  if (cleanPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  try {
    if (sectorId) {
      const sector = await prisma.sector.findFirst({ where: { id: sectorId, companyId } });
      if (!sector) {
        return res.status(400).json({ error: 'Invalid department selection for this company.' });
      }
    }

    const digits = mobileNumber ? String(mobileNumber).replace(/\D/g, '') : '';
    const cleanMobile = digits.length > 0 ? digits : null;
    const hashedPassword = await bcrypt.hash(cleanPassword, 10);

    const employee = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        mobileNumber: cleanMobile,
        password: hashedPassword,
        role: 'EMPLOYEE',
        companyId,
        sectorId: sectorId || null,
        weeklyOff: weeklyOff || 'Sunday'
      }
    });

    res.status(201).json({
      message: 'Employee added successfully',
      employee: {
        id: employee.id,
        name: employee.name,
        email: employee.email,
        mobileNumber: employee.mobileNumber,
        sectorId: employee.sectorId,
        weeklyOff: employee.weeklyOff
      }
    });
  } catch (err) {
    if (err.code === 'P2002') {
      const target = String(err.meta?.target || '');
      if (target.includes('mobileNumber')) {
        return res.status(400).json({ error: 'This mobile number is already registered.' });
      }
      return res.status(400).json({ error: 'This email is already registered.' });
    }
    res.status(500).json({ error: 'Failed to add employee' });
  }
};

const updateEmployee = async (req, res) => {
  const { id } = req.params;
  const { name, email, sectorId, mobileNumber, weeklyOff } = req.body || {};
  const companyId = req.user.companyId;

  try {
    const existing = await prisma.user.findFirst({
      where: companyId ? { id, companyId } : { id }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    if (sectorId) {
      const sector = await prisma.sector.findFirst({
        where: { id: sectorId, companyId: existing.companyId }
      });
      if (!sector) {
        return res.status(400).json({ error: 'Invalid department selection for this company.' });
      }
    }

    let normalizedMobile;
    if (mobileNumber !== undefined) {
      const digits = String(mobileNumber).replace(/\D/g, '');
      normalizedMobile = digits.length > 0 ? digits : null;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name: name ? xss(String(name).trim()) : undefined,
        email: email ? xss(String(email).trim().toLowerCase()) : undefined,
        mobileNumber: normalizedMobile,
        sectorId: sectorId === undefined ? undefined : (sectorId || null),
        weeklyOff: weeklyOff !== undefined ? weeklyOff : undefined
      },
      select: {
        id: true,
        name: true,
        email: true,
        mobileNumber: true,
        sectorId: true,
        weeklyOff: true,
        forgotCheckoutCount: true,
        createdAt: true
      }
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2002') {
      const target = String(err.meta?.target || '');
      if (target.includes('mobileNumber')) {
        return res.status(400).json({ error: 'This mobile number is already registered.' });
      }
      return res.status(400).json({ error: 'This email is already registered.' });
    }
    res.status(500).json({ error: 'Failed to update employee' });
  }
};

const deleteEmployee = async (req, res) => {
  const { id } = req.params;
  try {
    const whereClause = req.user.companyId ? { id, companyId: req.user.companyId } : { id };
    const existing = await prisma.user.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    await prisma.user.delete({ where: { id } });
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete employee' });
  }
};

const resetStrikes = async (req, res) => {
  const { id } = req.params;
  try {
    const whereClause = req.user.companyId ? { id, companyId: req.user.companyId } : { id };
    const existing = await prisma.user.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    await prisma.user.update({
      where: { id },
      data: { forgotCheckoutCount: 0 }
    });
    res.json({ message: 'Compliance strikes reset successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset strikes' });
  }
};

const resetEmployeePassword = async (req, res) => {
  const { id } = req.params;
  const { password } = req.body || {};
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }
  try {
    const whereClause = req.user.companyId ? { id, companyId: req.user.companyId } : { id };
    const existing = await prisma.user.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    const hashedPassword = await bcrypt.hash(String(password), 10);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword }
    });
    res.json({ message: 'Employee password reset successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

const resetEmployeeDevice = async (req, res) => {
  const { id } = req.params;
  try {
    const whereClause = req.user.companyId ? { id, companyId: req.user.companyId } : { id };
    const existing = await prisma.user.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    await prisma.user.update({
      where: { id },
      data: { deviceId: null, otpCode: null, otpExpiry: null }
    });
    await logAction({
      companyId: existing.companyId,
      userId: req.user.id,
      action: 'ADMIN_RESET_DEVICE',
      details: `Cleared bound device for ${existing.email}`,
      ip: req.ip
    });
    res.json({ message: 'Bound device reset successfully. Next login will bind the new device.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset bound device' });
  }
};

const toggleEmployeeActive = async (req, res) => {
  const { id } = req.params;
  try {
    const whereClause = req.user.companyId ? { id, companyId: req.user.companyId } : { id };
    const existing = await prisma.user.findFirst({ where: whereClause });
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found.' });
    }
    const nextActive = existing.isActive === false;
    const updated = await prisma.user.update({
      where: { id },
      data: {
        isActive: nextActive,
        ...(nextActive ? {} : { deviceId: null, otpCode: null, otpExpiry: null })
      },
      select: { id: true, name: true, email: true, isActive: true }
    });
    await logAction({
      companyId: existing.companyId,
      userId: req.user.id,
      action: nextActive ? 'EMPLOYEE_REACTIVATED' : 'EMPLOYEE_DEACTIVATED',
      details: `${existing.email} marked ${nextActive ? 'active' : 'inactive'}`,
      ip: req.ip
    });
    res.json({
      message: nextActive ? 'Employee account reactivated' : 'Employee account deactivated (history preserved)',
      employee: updated
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle employee active status' });
  }
};

const bulkImportEmployees = async (req, res) => {
  const companyId = req.user.companyId;
  const rows = Array.isArray(req.body?.employees) ? req.body.employees : [];

  if (!companyId) {
    return res.status(400).json({ error: 'Company context is required for bulk import.' });
  }
  if (rows.length === 0 || rows.length > 50) {
    return res.status(400).json({ error: 'Provide between 1 and 50 employees per batch.' });
  }

  try {
    const existingSectors = await prisma.sector.findMany({ where: { companyId } });
    const sectorMap = new Map(existingSectors.map((s) => [s.name.toLowerCase(), s.id]));

    let created = 0;
    const skipped = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const cleanName = row.name ? xss(String(row.name).trim()) : '';
      const cleanEmail = row.email ? xss(String(row.email).trim().toLowerCase()) : '';
      const cleanPassword = String(row.password || '');

      if (!cleanName || !cleanEmail || cleanPassword.length < 6) {
        skipped.push({ row: i + 1, email: cleanEmail || '(missing)', reason: 'Name, email, and 6+ char password required' });
        continue;
      }

      let sectorId = null;
      const sectorName = row.sector ? String(row.sector).trim() : '';
      if (sectorName) {
        const key = sectorName.toLowerCase();
        if (sectorMap.has(key)) {
          sectorId = sectorMap.get(key);
        } else {
          const newSec = await prisma.sector.create({ data: { name: xss(sectorName), companyId } });
          sectorId = newSec.id;
          sectorMap.set(key, sectorId);
        }
      }

      const digits = row.mobileNumber ? String(row.mobileNumber).replace(/\D/g, '') : '';
      const cleanMobile = digits.length > 0 ? digits : null;
      const hashedPassword = await bcrypt.hash(cleanPassword, 8);

      try {
        await prisma.user.create({
          data: {
            name: cleanName,
            email: cleanEmail,
            mobileNumber: cleanMobile,
            password: hashedPassword,
            role: 'EMPLOYEE',
            companyId,
            sectorId,
            weeklyOff: row.weeklyOff ? xss(String(row.weeklyOff).trim()) : 'Sunday',
            isActive: true
          }
        });
        created++;
      } catch (err) {
        if (err.code === 'P2002') {
          skipped.push({ row: i + 1, email: cleanEmail, reason: 'Duplicate email or mobile number' });
        } else {
          skipped.push({ row: i + 1, email: cleanEmail, reason: 'Failed to create record' });
        }
      }
    }

    res.status(201).json({
      message: `Imported ${created} employees${skipped.length ? ` (${skipped.length} skipped)` : ''}.`,
      created,
      skipped
    });
  } catch (err) {
    console.error('Bulk Import Error:', err);
    res.status(500).json({ error: 'Bulk employee import failed' });
  }
};

const adjustAttendanceLog = async (req, res) => {
  const companyId = req.user.companyId;
  const { id } = req.params;
  const { userId, checkIn, checkOut, status, notes } = req.body || {};

  const validStatuses = ['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'WEEKLY_OFF', 'HOLIDAY'];
  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid attendance status.' });
  }

  try {
    const cleanNotes = notes ? xss(String(notes).trim()) : 'Admin manual adjustment';

    if (id) {
      const existing = await prisma.attendance.findFirst({
        where: companyId ? { id, companyId } : { id }
      });
      if (!existing) {
        return res.status(404).json({ error: 'Attendance record not found.' });
      }
      const nextIn = checkIn ? new Date(checkIn) : existing.checkIn;
      const nextOut = checkOut === null ? null : (checkOut ? new Date(checkOut) : existing.checkOut);
      if (Number.isNaN(nextIn.getTime()) || (nextOut && (Number.isNaN(nextOut.getTime()) || nextOut <= nextIn))) {
        return res.status(400).json({ error: 'Invalid check-in or check-out timestamp.' });
      }

      const txRes = await withAttendanceLock(
        prisma,
        getAttendanceLockKey(existing.userId, nextIn),
        async (tx) => {
          const conflicting = await findSameDayAttendance(tx, existing.userId, nextIn, id);
          if (conflicting) {
            return { errorStatus: 409, error: 'Another attendance record already exists for this employee on that shift date.' };
          }
          const updated = await tx.attendance.update({
            where: { id },
            data: {
              checkIn: nextIn,
              checkOut: nextOut,
              status: status || existing.status,
              isAutoCheckout: false,
              notes: cleanNotes
            }
          });
          return { updated };
        }
      );

      if (txRes.errorStatus) {
        return res.status(txRes.errorStatus).json({ error: txRes.error });
      }
      return res.json({ message: 'Attendance log updated', log: txRes.updated });
    }

    if (!userId || !checkIn) {
      return res.status(400).json({ error: 'Employee ID and check-in time are required.' });
    }

    const targetUser = await prisma.user.findFirst({
      where: companyId ? { id: userId, companyId } : { id: userId }
    });
    if (!targetUser) {
      return res.status(404).json({ error: 'Employee not found in company.' });
    }

    const parsedIn = new Date(checkIn);
    const parsedOut = checkOut ? new Date(checkOut) : null;
    if (Number.isNaN(parsedIn.getTime()) || (parsedOut && (Number.isNaN(parsedOut.getTime()) || parsedOut <= parsedIn))) {
      return res.status(400).json({ error: 'Invalid check-in or check-out timestamp.' });
    }

    const txRes = await withAttendanceLock(
      prisma,
      getAttendanceLockKey(targetUser.id, parsedIn),
      async (tx) => {
        const existingSameDay = await findSameDayAttendance(tx, targetUser.id, parsedIn);
        if (existingSameDay) {
          const isSystemPlaceholder = String(existingSameDay.notes || '').startsWith('SYSTEM_GEN:');
          if (isSystemPlaceholder) {
            const updated = await tx.attendance.update({
              where: { id: existingSameDay.id },
              data: {
                checkIn: parsedIn,
                checkOut: parsedOut,
                status: status || 'PRESENT',
                isAutoCheckout: false,
                notes: cleanNotes
              }
            });
            return { statusCode: 200, log: updated, message: 'Attendance entry updated' };
          }
          return {
            errorStatus: 409,
            error: 'An attendance entry already exists for this employee on that date. Please edit the existing log instead.'
          };
        }

        const created = await tx.attendance.create({
          data: {
            companyId: targetUser.companyId,
            userId: targetUser.id,
            checkIn: parsedIn,
            checkOut: parsedOut,
            status: status || 'PRESENT',
            isAutoCheckout: false,
            notes: cleanNotes
          }
        });
        return { statusCode: 201, log: created, message: 'Attendance entry recorded' };
      }
    );

    if (txRes.errorStatus) {
      return res.status(txRes.errorStatus).json({ error: txRes.error });
    }
    res.status(txRes.statusCode).json({ message: txRes.message, log: txRes.log });
  } catch (err) {
    console.error('Adjust Attendance Error:', err);
    res.status(500).json({ error: 'Failed to save attendance adjustment' });
  }
};

const getEmployees = async (req, res) => {
  try {
    const companyId = resolveCompanyScope(req);
    const where = req.user.role === 'SUPER_ADMIN' && !companyId
      ? { role: 'EMPLOYEE' }
      : { companyId, role: 'EMPLOYEE' };

    const employees = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        mobileNumber: true,
        createdAt: true,
        forgotCheckoutCount: true,
        sector: { select: { name: true } },
        sectorId: true,
        companyId: true,
        weeklyOff: true,
        isActive: true,
        deviceId: true
      },
      orderBy: { name: 'asc' }
    });

    const liveMap = await resolveLiveStatusMap(companyId, employees);

    res.json(
      employees.map(({ deviceId, ...rest }) => ({
        ...rest,
        deviceBound: Boolean(deviceId),
        todayStatus: liveMap[rest.id]?.status || (rest.isActive === false ? 'INACTIVE' : 'ABSENT'),
        todayCheckIn: liveMap[rest.id]?.checkIn || null,
        todayCheckOut: liveMap[rest.id]?.checkOut || null
      }))
    );
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
};

const getAnalytics = async (req, res) => {
  try {
    const companyId = resolveCompanyScope(req);
    const totalEmployees = await prisma.user.count({
      where: { role: 'EMPLOYEE', isActive: true, ...(companyId ? { companyId } : {}) }
    });

    const todayStart = getAttendanceDayStart(new Date());
    const windowStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
    const todayEnd = getAttendanceDayEnd(new Date());

    // Fetch all 7 days in a single query (active employees only)
    const logs = await prisma.attendance.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        user: { isActive: true },
        checkIn: { gte: windowStart, lt: todayEnd }
      },
      select: { userId: true, status: true, checkIn: true }
    });

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const analyticsData = Array.from({ length: 7 }, (_, idx) => {
      const offsetDays = 6 - idx;
      const dayStart = new Date(todayStart.getTime() - offsetDays * 24 * 60 * 60 * 1000);
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      const dayLogs = logs.filter((l) => l.checkIn >= dayStart && l.checkIn < dayEnd);

      const userBest = getUserBestStatusMap(dayLogs);
      const present = Object.values(userBest).filter((s) => s === 'PRESENT' || s === 'LATE').length;
      const late = Object.values(userBest).filter((s) => s === 'LATE').length;
      const onLeave = Object.values(userBest).filter((s) => s === 'LEAVE').length;
      const off = Object.values(userBest).filter((s) => s === 'WEEKLY_OFF' || s === 'HOLIDAY').length;
      const absent = Math.max(0, totalEmployees - present - onLeave - off);

      const istDate = getISTDate(dayStart);
      return {
        name: dayNames[istDate.getUTCDay()],
        Present: present,
        Late: late,
        Absent: absent,
        Leave: onLeave
      };
    });

    const todayBucket = analyticsData[analyticsData.length - 1];
    const rtPresent = todayBucket.Present;
    const rtLeave = todayBucket.Leave;
    const rtAbsent = todayBucket.Absent;
    const totalPresentLogs = analyticsData.reduce((s, d) => s + d.Present, 0);
    const totalLateLogs = analyticsData.reduce((s, d) => s + d.Late, 0);

    const prevHalfAvg = (analyticsData[0].Present + analyticsData[1].Present + analyticsData[2].Present) / 3;
    const currHalfAvg = (analyticsData[4].Present + analyticsData[5].Present + analyticsData[6].Present) / 3;
    let growthStr = '0.0%';
    if (prevHalfAvg > 0) {
      const pct = ((currHalfAvg - prevHalfAvg) / prevHalfAvg) * 100;
      growthStr = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
    }

    res.json({
      chartData: analyticsData,
      pieData: [
        { name: 'Present', value: totalEmployees > 0 ? Math.round((rtPresent / totalEmployees) * 100) : 0 },
        { name: 'Absent', value: totalEmployees > 0 ? Math.round((rtAbsent / totalEmployees) * 100) : 0 },
        { name: 'Leave', value: totalEmployees > 0 ? Math.round((rtLeave / totalEmployees) * 100) : 0 }
      ],
      stats: {
        avgAttendance: totalEmployees > 0 ? Math.round((rtPresent / totalEmployees) * 100) : 0,
        lateRate: totalPresentLogs > 0 ? Math.round((totalLateLogs / totalPresentLogs) * 100) : 0,
        growth: growthStr
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const downloadAttendanceReport = async (req, res) => {
  const { range, start, end } = req.query;
  const companyId = resolveCompanyScope(req);

  try {
    let startDate = getAttendanceDayStart(new Date());
    let endDate = getAttendanceDayEnd(new Date());

    if (range === 'today') {
      startDate = getAttendanceDayStart(new Date());
    } else if (range === 'weekly') {
      startDate = new Date(startDate.getTime() - 6 * 24 * 60 * 60 * 1000);
    } else if (range === 'monthly') {
      startDate = new Date(startDate.getTime() - 29 * 24 * 60 * 60 * 1000);
    } else if (range === 'yearly') {
      startDate = new Date(startDate.getTime() - 365 * 24 * 60 * 60 * 1000);
    } else if (range === 'custom' && start && end) {
      startDate = getAttendanceDayStart(new Date(`${start}T12:00:00+05:30`));
      endDate = getAttendanceDayEnd(new Date(`${end}T12:00:00+05:30`));
    }

    const attendance = await prisma.attendance.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        checkIn: { gte: startDate, lt: endDate }
      },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { checkIn: 'desc' },
      take: 5000
    });

    const escapeCsv = (val) => {
      let s = String(val ?? '');
      // Defend against CSV spreadsheet formula injection
      if (/^[=+\-@\t\r]/.test(s)) {
        s = `'${s}`;
      }
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };

    let csv = 'Employee,Email,Check In Date,Check In Time,Check Out Time,Status,Variance (Minutes),Notes\n';
    attendance.forEach((log) => {
      let variance = '--';
      if (log.checkIn && log.checkOut && !log.isAutoCheckout) {
        variance = Math.round((new Date(log.checkOut) - new Date(log.checkIn)) / 60000);
      }
      const finalNotes = log.isAutoCheckout ? 'Auto checked out' : (log.notes || '');
      const checkInDateStr = formatISTDisplayDate(log.checkIn);
      const checkInTime = formatISTTime(log.checkIn);
      const checkOutTime = log.checkOut && !log.isAutoCheckout ? formatISTTime(log.checkOut) : '--';
      csv += `${escapeCsv(log.user?.name)},${escapeCsv(log.user?.email)},${escapeCsv(checkInDateStr)},${escapeCsv(checkInTime)},${escapeCsv(checkOutTime)},${escapeCsv(log.status)},${variance},${escapeCsv(finalNotes)}\n`;
    });

    const safeRange = (range || 'custom').replace(/[^a-z0-9_-]/gi, '_');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_report_${safeRange}.csv"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate report' });
  }
};

const updateCompany = async (req, res) => {
  const { name, address } = req.body || {};
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company workspace context is required.' });
  }
  const cleanName = name ? xss(String(name).trim()) : undefined;
  const cleanAddress = address !== undefined ? xss(String(address).trim()) : undefined;

  if (cleanName !== undefined && !cleanName) {
    return res.status(400).json({ error: 'Company name cannot be empty.' });
  }

  try {
    const updated = await prisma.company.update({
      where: { id: req.user.companyId },
      data: { name: cleanName, address: cleanAddress }
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(400).json({ error: 'Company name already in use.' });
    }
    res.status(500).json({ error: 'Failed to update company profile.' });
  }
};

const createTicket = async (req, res) => {
  const { subject, description, priority } = req.body || {};
  const cleanSubject = subject ? xss(String(subject).trim()) : '';
  const cleanDescription = description ? xss(String(description).trim()) : '';
  const cleanPriority = ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(priority) ? priority : 'NORMAL';

  if (!cleanSubject || !cleanDescription) {
    return res.status(400).json({ error: 'Subject and description are required.' });
  }
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company workspace context is required.' });
  }

  try {
    const ticket = await prisma.supportTicket.create({
      data: {
        companyId: req.user.companyId,
        userId: req.user.id,
        subject: cleanSubject,
        description: cleanDescription,
        priority: cleanPriority
      }
    });
    res.json(ticket);
  } catch (err) {
    res.status(500).json({ error: 'Failed to transmit support ticket.' });
  }
};

const getCompanyTickets = async (req, res) => {
  try {
    const where = req.user.companyId ? { companyId: req.user.companyId } : {};
    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        user: { select: { name: true } },
        replies: { include: { user: { select: { name: true } } }, orderBy: { createdAt: 'asc' } }
      },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tickets.' });
  }
};

const getSpatialDensity = async (req, res) => {
  const { range } = req.query;
  const companyId = resolveCompanyScope(req);
  try {
    let startDate = null;
    const todayStart = getAttendanceDayStart(new Date());
    if (range === 'today') startDate = todayStart;
    else if (range === 'week') startDate = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
    else if (range === 'month') startDate = new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000);

    const logs = await prisma.attendance.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        ...(startDate ? { checkIn: { gte: startDate } } : {})
      },
      select: { checkInLocation: true, status: true },
      take: 2000
    });

    const densityPoints = logs
      .filter((l) => l.checkInLocation && l.checkInLocation.includes(','))
      .map((l) => {
        const [lat, lng] = l.checkInLocation.split(',').map(Number);
        return { lat, lng, weight: l.status === 'LATE' ? 0.5 : 1 };
      })
      .filter((p) => !Number.isNaN(p.lat) && !Number.isNaN(p.lng));
    res.json(densityPoints);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getStatusEmployees = async (req, res) => {
  const { status } = req.params;
  const companyId = resolveCompanyScope(req);
  const normalizedTarget = String(status || '').toUpperCase();

  try {
    const totalEmployees = await prisma.user.findMany({
      where: { role: 'EMPLOYEE', isActive: true, ...(companyId ? { companyId } : {}) },
      select: { id: true, name: true, companyId: true, weeklyOff: true, isActive: true, sector: { select: { name: true } } }
    });

    const liveMap = await resolveLiveStatusMap(companyId, totalEmployees);

    const filtered = totalEmployees.filter((emp) => {
      const currentStatus = liveMap[emp.id]?.status;
      if (normalizedTarget === 'PRESENT') return currentStatus === 'PRESENT' || currentStatus === 'LATE';
      if (normalizedTarget === 'LATE') return currentStatus === 'LATE';
      if (normalizedTarget === 'LEAVE') return currentStatus === 'LEAVE';
      if (normalizedTarget === 'WEEKLY_OFF') return currentStatus === 'WEEKLY_OFF' || currentStatus === 'HOLIDAY';
      if (normalizedTarget === 'ABSENT') return currentStatus === 'ABSENT';
      return false;
    });

    res.json(
      filtered.map((f) => ({
        id: f.id,
        name: f.name,
        sector: f.sector?.name || 'N/A',
        todayStatus: liveMap[f.id]?.status || 'ABSENT'
      }))
    );
  } catch (err) {
    console.error('Status Employees Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

module.exports = {
  getAttendanceSummary,
  getAllAttendance,
  addEmployee,
  updateEmployee,
  deleteEmployee,
  getEmployees,
  getAnalytics,
  downloadAttendanceReport,
  updateCompany,
  createTicket,
  getCompanyTickets,
  getSpatialDensity,
  resetStrikes,
  resetEmployeePassword,
  resetEmployeeDevice,
  toggleEmployeeActive,
  bulkImportEmployees,
  adjustAttendanceLog,
  getStatusEmployees
};
