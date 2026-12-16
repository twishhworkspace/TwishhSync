const xss = require('xss');
const prisma = require('../db');
const { getAttendanceDayStart, getAttendanceDayEnd } = require('../utils/timezone');
const { withAttendanceLock, getAttendanceLockKey, findSameDayAttendance } = require('../utils/attendanceLock');

const submitRegularization = async (req, res) => {
  if (req.user?.role === 'EMPLOYEE') {
    return res.status(403).json({
      error: 'Manual punch requests are disabled for employees. Please contact your admin.'
    });
  }

  const { attendanceDate, requestedIn, requestedOut, reason } = req.body || {};
  const userId = req.user.id;
  const companyId = req.user.companyId;

  if (!companyId) {
    return res.status(400).json({ error: 'Company membership is required for regularization requests.' });
  }

  const cleanReason = reason ? xss(String(reason).trim()) : '';
  if (!attendanceDate || !requestedIn || !cleanReason) {
    return res.status(400).json({ error: 'Date, check-in time, and reason are required.' });
  }

  const parsedDate = new Date(`${attendanceDate}T12:00:00+05:30`);
  const parsedIn = new Date(requestedIn);
  const parsedOut = requestedOut ? new Date(requestedOut) : null;

  if (Number.isNaN(parsedDate.getTime()) || Number.isNaN(parsedIn.getTime())) {
    return res.status(400).json({ error: 'Invalid date or check-in timestamp.' });
  }
  if (parsedOut && (Number.isNaN(parsedOut.getTime()) || parsedOut <= parsedIn)) {
    return res.status(400).json({ error: 'Check-out time must be later than check-in time.' });
  }

  const todayEnd = getAttendanceDayEnd(new Date());
  if (parsedIn > todayEnd) {
    return res.status(400).json({ error: 'Cannot regularize a future shift.' });
  }

  try {
    const request = await prisma.regularizationRequest.create({
      data: {
        companyId,
        userId,
        attendanceDate: getAttendanceDayStart(parsedDate),
        requestedIn: parsedIn,
        requestedOut: parsedOut,
        reason: cleanReason,
        status: 'PENDING'
      }
    });

    res.status(201).json({ message: 'Regularization request submitted successfully', request });
  } catch (err) {
    console.error('Submit Regularization Error:', err);
    res.status(500).json({ error: 'Failed to submit regularization request.' });
  }
};

const getMyRegularizations = async (req, res) => {
  const userId = req.user.id;
  const { status } = req.query;

  try {
    const where = { userId };
    if (status) {
      where.status = { in: String(status).split(',').map((s) => s.trim()) };
    }

    const list = await prisma.regularizationRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch regularization requests.' });
  }
};

const getAllRegularizations = async (req, res) => {
  const companyId = req.user.companyId;
  const { status } = req.query;

  try {
    const where = companyId ? { companyId } : {};
    if (status) {
      where.status = { in: String(status).split(',').map((s) => s.trim()) };
    }

    const list = await prisma.regularizationRequest.findMany({
      where,
      include: {
        user: { select: { name: true, email: true, sector: { select: { name: true } } } }
      },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch company regularization requests.' });
  }
};

const processRegularization = async (req, res) => {
  const { id } = req.params;
  const { action, adminNotes } = req.body || {};

  if (!['APPROVE', 'REJECT'].includes(action)) {
    return res.status(400).json({ error: 'Action must be APPROVE or REJECT.' });
  }

  try {
    const existing = await prisma.regularizationRequest.findFirst({
      where: req.user.companyId ? { id, companyId: req.user.companyId } : { id }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Regularization request not found.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({ error: `Request is already ${existing.status.toLowerCase()}.` });
    }

    const newStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const cleanAdminNotes = adminNotes ? xss(String(adminNotes).trim()) : '';

    const txRes = await withAttendanceLock(
      prisma,
      getAttendanceLockKey(existing.userId, existing.requestedIn),
      async (tx) => {
        const fresh = await tx.regularizationRequest.findFirst({
          where: req.user.companyId ? { id, companyId: req.user.companyId } : { id }
        });
        if (!fresh) return { errorStatus: 404, error: 'Regularization request not found.' };
        if (fresh.status !== 'PENDING') return { errorStatus: 400, error: `Request is already ${fresh.status.toLowerCase()}.` };

        await tx.regularizationRequest.update({
          where: { id },
          data: {
            status: newStatus,
            adminNotes: cleanAdminNotes || null
          }
        });

        if (action === 'APPROVE') {
          const existingAtt = await findSameDayAttendance(tx, fresh.userId, fresh.requestedIn);

          const noteText = `Regularized: ${fresh.reason}`;
          if (existingAtt) {
            await tx.attendance.update({
              where: { id: existingAtt.id },
              data: {
                checkIn: fresh.requestedIn,
                checkOut: fresh.requestedOut || existingAtt.checkOut,
                status: 'PRESENT',
                isAutoCheckout: false,
                notes: noteText
              }
            });
          } else {
            await tx.attendance.create({
              data: {
                companyId: fresh.companyId,
                userId: fresh.userId,
                checkIn: fresh.requestedIn,
                checkOut: fresh.requestedOut || null,
                status: 'PRESENT',
                isAutoCheckout: false,
                notes: noteText
              }
            });
          }
        }
        return { ok: true };
      }
    );

    if (txRes.errorStatus) {
      return res.status(txRes.errorStatus).json({ error: txRes.error });
    }

    res.json({ message: `Regularization request ${newStatus.toLowerCase()} successfully.` });
  } catch (err) {
    console.error('Process Regularization Error:', err);
    res.status(500).json({ error: 'Failed to process regularization request.' });
  }
};

module.exports = {
  submitRegularization,
  getMyRegularizations,
  getAllRegularizations,
  processRegularization
};

