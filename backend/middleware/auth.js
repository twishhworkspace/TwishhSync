const jwt = require('jsonwebtoken');
const prisma = require('../db');

const TEN_YEARS_MS = 10 * 365 * 24 * 60 * 60 * 1000;

const authenticateToken = async (req, res, next) => {
  let token = req.cookies.token ||
              req.headers['x-access-token'] ||
              req.headers['authorization'];

  if (token && token.startsWith('Bearer ')) {
    token = token.split(' ')[1];
  }

  if (token === 'null' || token === 'undefined' || !token) {
    token = null;
  }

  if (!token) {
    console.warn(`[AUTH_FAILURE] Missing token for ${req.method} ${req.originalUrl} | IP: ${req.ip}`);
    return res.status(401).json({ error: 'Access token required' });
  }

  if (!process.env.JWT_SECRET) {
    console.error('CRITICAL: JWT_SECRET is not defined.');
    return res.status(500).json({ error: 'Authentication service misconfigured' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        role: true,
        companyId: true,
        deviceId: true,
        isActive: true,
        company: { select: { status: true } }
      }
    });

    if (!dbUser) {
      return res.status(401).json({ error: 'User account not found', code: 'INVALID_SESSION' });
    }

    if (dbUser.isActive === false) {
      return res.status(403).json({
        error: 'Your account has been deactivated. Contact your administrator.',
        code: 'ACCOUNT_DEACTIVATED'
      });
    }

    if (dbUser.company?.status === 'SUSPENDED' && dbUser.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Your company access has been suspended by the platform administrator.' });
    }

    // Single-device binding enforcement for EMPLOYEE accounts (admins can use multiple devices)
    if (process.env.DISABLE_DEVICE_BINDING !== 'true' && dbUser.role === 'EMPLOYEE' && dbUser.deviceId) {
      const headerDeviceId = req.headers['x-device-id'];
      const tokenDeviceId = decoded.deviceId;
      if ((tokenDeviceId && tokenDeviceId !== dbUser.deviceId) ||
          (headerDeviceId && headerDeviceId !== dbUser.deviceId) ||
          !tokenDeviceId) {
        return res.status(401).json({
          error: 'Session invalidated: your account signed in on another device.',
          code: 'DEVICE_CHANGED'
        });
      }
    }

    // Keep browser cookie alive on long-lived bound sessions
    if (!req.cookies.token) {
      const isProd = process.env.NODE_ENV === 'production';
      res.cookie('token', token, {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        path: '/',
        maxAge: TEN_YEARS_MS
      });
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      role: dbUser.role,
      companyId: dbUser.companyId,
      deviceId: dbUser.deviceId
    };
    next();
  } catch (err) {
    console.warn(`[AUTH_FAILURE] Invalid token for ${req.method} ${req.originalUrl} | Error: ${err.message}`);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
    }
    next();
  };
};

module.exports = { authenticateToken, authorizeRoles };
