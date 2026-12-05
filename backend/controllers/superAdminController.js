const bcrypt = require('bcryptjs');
const xss = require('xss');
const prisma = require('../db');
const { getAttendanceDayStart } = require('../utils/timezone');

const VALID_COMPANY_STATUSES = ['ACTIVE', 'SUSPENDED'];
const VALID_BROADCAST_TYPES = ['INFO', 'WARNING', 'CRITICAL', 'EMERGENCY', 'ANNOUNCEMENT'];

const getGlobalStats = async (_req, res) => {
  try {
    const todayStart = getAttendanceDayStart(new Date());

    const [companyCount, userCount, activeSessions, heatmapData, activeAlerts] = await Promise.all([
      prisma.company.count(),
      prisma.user.count({ where: { role: { not: 'SUPER_ADMIN' } } }),
      prisma.attendance.count({ where: { checkOut: null, checkIn: { gte: todayStart } } }),
      prisma.attendance.findMany({
        where: { checkIn: { gte: todayStart } },
        select: { checkInLocation: true },
        take: 1000
      }),
      prisma.systemBroadcast.count({ where: { active: true } })
    ]);

    const coordinates = heatmapData
      .filter((a) => a.checkInLocation && a.checkInLocation.includes(','))
      .map((a) => {
        const coords = a.checkInLocation.split(',').map((s) => parseFloat(s.trim()));
        return { lat: coords[0], lng: coords[1] };
      })
      .filter((c) => !Number.isNaN(c.lat) && !Number.isNaN(c.lng));

    const openTickets = await prisma.supportTicket.count({ where: { status: 'OPEN' } });

    res.json({
      companies: companyCount,
      users: userCount,
      activeSessions,
      systemAlerts: activeAlerts + openTickets,
      heatmap: coordinates
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch platform telemetry' });
  }
};

const getAllCompanies = async (_req, res) => {
  try {
    const companies = await prisma.company.findMany({
      include: {
        _count: { select: { users: true, attendances: true } },
        users: { where: { role: 'COMPANY_ADMIN' }, select: { name: true, email: true }, take: 1 }
      },
      orderBy: { createdAt: 'desc' },
      take: 500
    });

    const formatted = companies.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      createdAt: c.createdAt,
      employeeCount: c._count.users,
      logCount: c._count.attendances,
      admin: c.users[0] || { name: 'UNSET', email: 'UNSET' }
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch company registry' });
  }
};

const updateCompanyAdminPassword = async (req, res) => {
  const { companyId } = req.params;
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  try {
    const admin = await prisma.user.findFirst({ where: { companyId, role: 'COMPANY_ADMIN' } });
    if (!admin) return res.status(404).json({ error: 'Primary admin node not found.' });
    const hashedPassword = await bcrypt.hash(String(newPassword), 10);
    await prisma.user.update({ where: { id: admin.id }, data: { password: hashedPassword } });
    res.json({ message: 'Administrative password override successful.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to override password.' });
  }
};

const deleteCompany = async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.company.delete({ where: { id } });
    res.json({ message: 'Company decommissioned successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to decommission company.' });
  }
};

const updateCompany = async (req, res) => {
  const { id } = req.params;
  const { name, status } = req.body || {};

  if (status !== undefined && !VALID_COMPANY_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid company status.' });
  }

  try {
    const updated = await prisma.company.update({
      where: { id },
      data: {
        ...(name && String(name).trim() ? { name: xss(String(name).trim()) } : {}),
        ...(status ? { status } : {})
      }
    });
    res.json({ message: 'Company synchronized.', company: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update company.' });
  }
};

const toggleCompanyStatus = async (req, res) => {
  const { id } = req.params;
  try {
    const company = await prisma.company.findUnique({ where: { id } });
    if (!company) return res.status(404).json({ error: 'Strategic node not found.' });
    const newStatus = company.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await prisma.company.update({ where: { id }, data: { status: newStatus } });
    res.json({ message: `Status updated to ${newStatus}`, status: newStatus });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle status.' });
  }
};

const createBroadcast = async (req, res) => {
  const { type, message } = req.body || {};
  const cleanMsg = message ? xss(String(message).trim()) : '';
  const cleanType = VALID_BROADCAST_TYPES.includes(type) ? type : 'INFO';

  if (!cleanMsg) {
    return res.status(400).json({ error: 'Broadcast message cannot be empty.' });
  }

  try {
    const broadcast = await prisma.systemBroadcast.create({
      data: { type: cleanType, message: cleanMsg }
    });
    res.json(broadcast);
  } catch (err) {
    res.status(500).json({ error: 'Failed to deploy broadcast.' });
  }
};

const getBroadcasts = async (_req, res) => {
  try {
    const broadcasts = await prisma.systemBroadcast.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json(broadcasts);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch broadcasts.' });
  }
};

const toggleBroadcast = async (req, res) => {
  const { id } = req.params;
  try {
    const b = await prisma.systemBroadcast.findUnique({ where: { id } });
    if (!b) return res.status(404).json({ error: 'Broadcast node not found.' });
    const updated = await prisma.systemBroadcast.update({ where: { id }, data: { active: !b.active } });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle broadcast.' });
  }
};

const getGlobalTickets = async (_req, res) => {
  try {
    const tickets = await prisma.supportTicket.findMany({
      include: {
        company: { select: { name: true } },
        user: { select: { name: true, email: true } },
        replies: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'asc' }
        },
        _count: { select: { replies: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 300
    });
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tickets.' });
  }
};

const replyToTicket = async (req, res) => {
  const { ticketId } = req.params;
  const cleanMessage = req.body?.message ? xss(String(req.body.message).trim()) : '';
  if (!cleanMessage) {
    return res.status(400).json({ error: 'Reply message is required.' });
  }

  try {
    const reply = await prisma.ticketReply.create({
      data: { ticketId, userId: req.user.id, message: cleanMessage, isAdmin: true }
    });
    res.json(reply);
  } catch (err) {
    res.status(500).json({ error: 'Failed to transmit reply.' });
  }
};

const runArchivalProtocol = async (_req, res) => {
  try {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const oldLogs = await prisma.attendance.findMany({
      where: { createdAt: { lt: oneYearAgo } },
      take: 5000
    });

    if (oldLogs.length === 0) {
      return res.json({ message: 'No records found matching archival criteria.' });
    }

    const archiveData = oldLogs.map((log) => ({
      id: log.id,
      companyId: log.companyId,
      userId: log.userId,
      checkIn: log.checkIn,
      checkOut: log.checkOut,
      checkInLocation: log.checkInLocation,
      checkOutLocation: log.checkOutLocation,
      status: log.status,
      notes: log.notes
    }));

    await prisma.$transaction([
      prisma.archivedAttendance.createMany({ data: archiveData, skipDuplicates: true }),
      prisma.attendance.deleteMany({ where: { id: { in: oldLogs.map((l) => l.id) } } })
    ]);

    res.json({ message: `Successfully archived ${oldLogs.length} attendance records.` });
  } catch (err) {
    res.status(500).json({ error: 'Archival protocol failed.' });
  }
};

module.exports = {
  getGlobalStats,
  getAllCompanies,
  updateCompanyAdminPassword,
  updateCompany,
  deleteCompany,
  toggleCompanyStatus,
  createBroadcast,
  getBroadcasts,
  toggleBroadcast,
  getGlobalTickets,
  replyToTicket,
  runArchivalProtocol
};
