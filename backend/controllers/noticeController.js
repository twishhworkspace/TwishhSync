const xss = require('xss');
const prisma = require('../db');
const { logAction } = require('../utils/logger');

const getNotices = async (req, res) => {
  try {
    if (!req.user.companyId && req.user.role !== 'SUPER_ADMIN') {
      return res.json([]);
    }
    const where = req.user.companyId ? { companyId: req.user.companyId, active: true } : { active: true };
    const notices = await prisma.companyNotice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json(notices);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notice board.' });
  }
};

const getRecentNotices = async (req, res) => {
  try {
    if (!req.user.companyId) {
      return res.json([]);
    }
    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const notices = await prisma.companyNotice.findMany({
      where: {
        companyId: req.user.companyId,
        active: true,
        OR: [
          { createdAt: { gte: twoDaysAgo } },
          { type: 'HOLIDAY', scheduledDate: { gte: todayStart } }
        ]
      },
      orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'desc' }],
      take: 50
    });
    res.json(notices);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notice board.' });
  }
};

const createNotice = async (req, res) => {
  const { title, message, type, scheduledDate } = req.body || {};
  const cleanTitle = title ? xss(String(title).trim()) : '';
  const cleanMessage = message ? xss(String(message).trim()) : '';
  const cleanType = ['NOTICE', 'HOLIDAY'].includes(type) ? type : 'NOTICE';

  if (!cleanTitle || !cleanMessage) {
    return res.status(400).json({ error: 'Notice title and message are required.' });
  }
  if (!req.user.companyId) {
    return res.status(400).json({ error: 'Company context is required.' });
  }

  let parsedDate = null;
  if (scheduledDate) {
    parsedDate = new Date(scheduledDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Invalid scheduled date.' });
    }
  }

  try {
    const notice = await prisma.companyNotice.create({
      data: {
        companyId: req.user.companyId,
        title: cleanTitle,
        message: cleanMessage,
        type: cleanType,
        scheduledDate: parsedDate
      }
    });

    await logAction({
      companyId: req.user.companyId,
      userId: req.user.id,
      action: 'NOTICE_CREATED',
      details: `New ${cleanType} issued: ${cleanTitle}`,
      ip: req.ip
    });

    res.json(notice);
  } catch (err) {
    res.status(500).json({ error: 'Failed to deploy notice.' });
  }
};

const deleteNotice = async (req, res) => {
  const { id } = req.params;
  try {
    const existing = await prisma.companyNotice.findFirst({
      where: { id, companyId: req.user.companyId }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Notice not found.' });
    }
    await prisma.companyNotice.delete({ where: { id } });
    res.json({ message: 'Notice retracted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retract notice.' });
  }
};

module.exports = {
  getNotices,
  getRecentNotices,
  createNotice,
  deleteNotice
};
