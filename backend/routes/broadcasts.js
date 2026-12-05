const express = require('express');
const router = express.Router();
const prisma = require('../db');
const { authenticateToken } = require('../middleware/auth');

// Fetch all active broadcasts for the global alert system
router.get('/active', authenticateToken, async (req, res) => {
  try {
    const broadcasts = await prisma.systemBroadcast.findMany({
      where: { active: true },
      orderBy: { createdAt: 'desc' },
      take: 5
    });
    res.json(broadcasts);
  } catch (err) {
    console.error('[BROADCAST] FETCH ERROR:', err);
    res.status(500).json({ error: 'Failed to fetch active alerts.' });
  }
});

module.exports = router;
