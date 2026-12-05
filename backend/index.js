require('dotenv').config();
if (!globalThis.crypto) {
  const { webcrypto } = require('node:crypto');
  globalThis.crypto = webcrypto;
}
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const prisma = require('./db');
const { globalLimiter } = require('./middleware/rateLimiters');
const errorMiddleware = require('./middleware/errorMiddleware');
const app = express();
const PORT = process.env.PORT || 5000;

// Trust the first proxy (Render load balancer)
app.set('trust proxy', 1);

// --- CRITICAL SECURITY MIDDLEWARE ORDER ---

// 1. CORS - MUST BE FIRST
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Access-Token', 'X-Device-Id']
}));

// 2. Security Headers (with CORS-friendly settings)
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// 4. Request Parsing
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// 5. Rate Limiting
app.use('/api/', globalLimiter);

// --- ROUTES ---

const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const attendanceRoutes = require('./routes/attendance');
const superAdminRoutes = require('./routes/superAdmin');
const broadcastRoutes = require('./routes/broadcasts');
const outLocationRoutes = require('./routes/outLocation');
const leaveRoutes = require('./routes/leave');
const regularizationRoutes = require('./routes/regularization');

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/broadcasts', broadcastRoutes);
app.use('/api/out-location', outLocationRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/regularization', regularizationRoutes);


// Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'active', timestamp: new Date() });
});

app.use(errorMiddleware);

const { startMaintenanceService } = require('./services/maintenanceService');

app.listen(PORT, () => {
  console.log(`🚀 Master Server listening on port ${PORT}`);
  // Start Background Maintenance (Auto-Checkout, Retention, Capacity)
  startMaintenanceService();
});
