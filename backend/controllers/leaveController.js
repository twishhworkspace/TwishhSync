const xss = require('xss');
const prisma = require('../db');
const { getAttendanceDayStart, getAttendanceDayEnd, IST_OFFSET } = require('../utils/timezone');
const { withAttendanceLock } = require('../utils/attendanceLock');

const submitLeaveRequest = async (req, res) => {
  const { startDate, endDate, reason } = req.body || {};
  const userId = req.user.id;

  if (!startDate || !endDate || !reason || !String(reason).trim()) {
    return res.status(400).json({ error: 'Start date, end date, and reason are required.' });
  }

  const parsedStart = new Date(startDate);
  const parsedEnd = new Date(endDate);
  if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
    return res.status(400).json({ error: 'Invalid start date or end date.' });
  }
  if (parsedEnd < parsedStart) {
    return res.status(400).json({ error: 'End date cannot be earlier than start date.' });
  }
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company workspace context is required.' });
  }

  try {
    const request = await prisma.leaveRequest.create({
      data: {
        userId,
        companyId: req.user.companyId,
        startDate: parsedStart,
        endDate: parsedEnd,
        reason: xss(String(reason).trim()),
        status: 'PENDING'
      }
    });

    res.json(request);
  } catch (err) {
    console.error('[LEAVE_CONTROLLER] Submit Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getMyLeaveRequests = async (req, res) => {
  const userId = req.user.id;
  const { status } = req.query;
  try {
    const where = { userId };
    if (status) {
      where.status = status.includes(',') ? { in: status.split(',') } : status;
    }

    const requests = await prisma.leaveRequest.findMany({
      where,
      include: { user: { select: { name: true, email: true, sector: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getAllLeaveRequests = async (req, res) => {
  const { status } = req.query;
  try {
    const where = req.user.role === 'SUPER_ADMIN' ? {} : { companyId: req.user.companyId };
    if (status) {
      where.status = status.includes(',') ? { in: status.split(',') } : status;
    }

    const requests = await prisma.leaveRequest.findMany({
      where,
      include: { user: { select: { name: true, email: true, sector: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 300
    });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const processLeaveRequest = async (req, res) => {
  const { id } = req.params;
  const { action } = req.body || {};

  if (!['APPROVE', 'REJECT'].includes(action)) {
    return res.status(400).json({ error: 'Action must be APPROVE or REJECT' });
  }

  try {
    const whereClause = req.user.role === 'SUPER_ADMIN' ? { id } : { id, companyId: req.user.companyId };
    const request = await prisma.leaveRequest.findFirst({ where: whereClause });

    if (!request) {
      return res.status(404).json({ error: 'Leave request not found or access denied.' });
    }

    const newStatus = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    const txRes = await withAttendanceLock(prisma, `leave:${request.userId}`, async (tx) => {
      const freshReq = await tx.leaveRequest.findFirst({ where: whereClause });
      if (!freshReq) {
        return { errorStatus: 404, error: 'Leave request not found or access denied.' };
      }
      if (freshReq.status !== 'PENDING') {
        return { errorStatus: 400, error: `Leave request is already ${freshReq.status.toLowerCase()}.` };
      }

      await tx.leaveRequest.update({
        where: { id },
        data: { status: newStatus }
      });

      // If approved, insert/update LEAVE attendance records aligned to IST 5:00 AM attendance days
      if (newStatus === 'APPROVED') {
        const startIst = new Date(new Date(freshReq.startDate).getTime() + IST_OFFSET);
        startIst.setUTCHours(10, 0, 0, 0);
        const endIst = new Date(new Date(freshReq.endDate).getTime() + IST_OFFSET);
        endIst.setUTCHours(10, 0, 0, 0);

        const rangeStart = getAttendanceDayStart(new Date(startIst.getTime() - IST_OFFSET));
        const rangeEnd = getAttendanceDayEnd(new Date(endIst.getTime() - IST_OFFSET));

        const existingLogs = await tx.attendance.findMany({
          where: {
            userId: freshReq.userId,
            checkIn: { gte: rangeStart, lt: rangeEnd }
          }
        });

        const toCreate = [];
        let cursor = new Date(startIst);
        while (cursor <= endIst) {
          const refUtc = new Date(cursor.getTime() - IST_OFFSET);
          const dayStart = getAttendanceDayStart(refUtc);
          const dayEnd = getAttendanceDayEnd(refUtc);

          const match = existingLogs.find((l) => l.checkIn >= dayStart && l.checkIn < dayEnd);
          if (!match) {
            toCreate.push({
              userId: freshReq.userId,
              companyId: freshReq.companyId,
              checkIn: refUtc,
              status: 'LEAVE',
              notes: `Approved Leave: ${freshReq.reason}`
            });
          } else {
            await tx.attendance.update({
              where: { id: match.id },
              data: {
                status: 'LEAVE',
                notes: match.notes ? `${match.notes} | Approved Leave: ${freshReq.reason}` : `Approved Leave: ${freshReq.reason}`
              }
            });
          }
          cursor.setUTCDate(cursor.getUTCDate() + 1);
        }

        if (toCreate.length > 0) {
          await tx.attendance.createMany({ data: toCreate });
        }
      }
      return { ok: true };
    });

    if (txRes.errorStatus) {
      return res.status(txRes.errorStatus).json({ error: txRes.error });
    }

    res.json({ message: `Leave request ${newStatus.toLowerCase()} successfully` });
  } catch (err) {
    console.error('[LEAVE_CONTROLLER] Process Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

module.exports = { submitLeaveRequest, getMyLeaveRequests, getAllLeaveRequests, processLeaveRequest };
