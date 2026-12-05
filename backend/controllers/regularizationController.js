const xss = require('xss');
const prisma = require('../db');
const { getAttendanceDayStart, getAttendanceDayEnd } = require('../utils/timezone');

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

    await prisma.$transaction(async (tx) => {
      await tx.regularizationRequest.update({
        where: { id },
        data: {
          status: newStatus,
          adminNotes: cleanAdminNotes || null
        }
      });

      if (action === 'APPROVE') {
        const dayStart = getAttendanceDayStart(existing.requestedIn);
        const dayEnd = getAttendanceDayEnd(existing.requestedIn);

        const existingAtt = await tx.attendance.findFirst({
          where: {
            userId: existing.userId,
            checkIn: { gte: dayStart, lt: dayEnd }
          },
          orderBy: { checkIn: 'asc' }
        });

        const noteText = `Regularized: ${existing.reason}`;
        if (existingAtt) {
          await tx.attendance.update({
            where: { id: existingAtt.id },
            data: {
              checkIn: existing.requestedIn,
              checkOut: existing.requestedOut || existingAtt.checkOut,
              status: 'PRESENT',
              isAutoCheckout: false,
              notes: noteText
            }
          });
        } else {
          await tx.attendance.create({
            data: {
              companyId: existing.companyId,
              userId: existing.userId,
              checkIn: existing.requestedIn,
              checkOut: existing.requestedOut || null,
              status: 'PRESENT',
              isAutoCheckout: false,
              notes: noteText
            }
          });
        }
      }
    });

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

