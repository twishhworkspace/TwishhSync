const xss = require('xss');
const prisma = require('../db');
const { getAttendanceDayStart, getAttendanceDayEnd } = require('../utils/timezone');

const COORD_REGEX = /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/;

const submitRequest = async (req, res) => {
  const { reason, location } = req.body || {};
  const userId = req.user.id;
  const cleanReason = reason ? xss(String(reason).trim()) : '';
  const cleanLocation = String(location || '').trim();

  if (!cleanReason) {
    return res.status(400).json({ error: 'Business reason is required.' });
  }
  if (!COORD_REGEX.test(cleanLocation)) {
    return res.status(400).json({ error: 'Valid GPS coordinates (lat, lng) are required.' });
  }
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company workspace context is required.' });
  }

  try {
    const request = await prisma.outLocationRequest.create({
      data: {
        userId,
        companyId: req.user.companyId,
        reason: cleanReason,
        location: cleanLocation,
        status: 'PENDING'
      }
    });

    res.json(request);
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getMyRequests = async (req, res) => {
  const userId = req.user.id;
  const { status } = req.query;
  try {
    const where = { userId };
    if (status) {
      where.status = status.includes(',') ? { in: status.split(',') } : status;
    }

    const requests = await prisma.outLocationRequest.findMany({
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

const getPendingRequests = async (req, res) => {
  const { status } = req.query;
  try {
    const where = req.user.role === 'SUPER_ADMIN' ? {} : { companyId: req.user.companyId };
    if (status) {
      where.status = status.includes(',') ? { in: status.split(',') } : status;
    }

    const requests = await prisma.outLocationRequest.findMany({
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

const processRequest = async (req, res) => {
  const { id } = req.params;
  const { action } = req.body || {};

  if (!['APPROVE', 'APPROVED', 'REJECT', 'REJECTED'].includes(action)) {
    return res.status(400).json({ error: 'Action must be APPROVE or REJECT' });
  }

  try {
    const whereClause = req.user.role === 'SUPER_ADMIN' ? { id } : { id, companyId: req.user.companyId };
    const request = await prisma.outLocationRequest.findFirst({ where: whereClause });

    if (!request) {
      return res.status(404).json({ error: 'Request not found or access denied.' });
    }

    const isApprove = action === 'APPROVE' || action === 'APPROVED';
    const newStatus = isApprove ? 'APPROVED' : 'REJECTED';

    await prisma.outLocationRequest.update({
      where: { id },
      data: { status: newStatus }
    });

    // Only grant PRESENT attendance when explicitly approved; rejecting does not overwrite valid on-site attendance
    if (isApprove) {
      const attendanceDayStart = getAttendanceDayStart(request.createdAt);
      const attendanceDayEnd = getAttendanceDayEnd(request.createdAt);

      const existingAttendance = await prisma.attendance.findFirst({
        where: {
          userId: request.userId,
          checkIn: { gte: attendanceDayStart, lt: attendanceDayEnd }
        }
      });

      if (existingAttendance) {
        await prisma.attendance.update({
          where: { id: existingAttendance.id },
          data: { status: 'PRESENT', notes: `Out-of-location: ${request.reason}` }
        });
      } else {
        await prisma.attendance.create({
          data: {
            userId: request.userId,
            companyId: request.companyId,
            checkIn: request.createdAt,
            status: 'PRESENT',
            notes: `Out-of-location: ${request.reason}`,
            checkInLocation: request.location
          }
        });
      }
    }

    res.json({ message: `Request ${newStatus.toLowerCase()} successfully` });
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

module.exports = { submitRequest, getMyRequests, getPendingRequests, processRequest };
