const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const asyncHandler = require('./utils/asyncHandler');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const planRoutes = require('./routes/planRoutes');
const membershipRoutes = require('./routes/membershipRoutes');
const trainerRoutes = require('./routes/trainerRoutes');
const classRoutes = require('./routes/classRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const cronRoutes = require('./routes/cronRoutes');
const { startMembershipReminder } = require('./jobs/membershipReminder');

function validateJwtSecret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('Set JWT_SECRET to a random secret of at least 32 characters.');
  }
}

if (process.env.VERCEL) validateJwtSecret();

const app = express();
const contentSecurityPolicy = helmet.contentSecurityPolicy.getDefaultDirectives();
contentSecurityPolicy['script-src'] = [...contentSecurityPolicy['script-src'], 'https://checkout.razorpay.com'];
contentSecurityPolicy['connect-src'] = [
  "'self'",
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'https://*.razorpay.com'
];
contentSecurityPolicy['frame-src'] = ["'self'", 'https://*.razorpay.com'];
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
  : [
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173'
  ];

app.use(helmet({ contentSecurityPolicy: { directives: contentSecurityPolicy } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.get('/api/status', (_req, res) => {
  res.json({ success: true, message: 'Gym Management System is running successfully' });
});
app.use('/api/cron', cronRoutes);
if (process.env.VERCEL) {
  app.use('/api', asyncHandler(async (_req, _res, next) => {
    await connectDB();
    next();
  }));
}
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/trainers', trainerRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/payments', paymentRoutes);
app.use(express.static(path.resolve(__dirname, '..', 'frontend')));
app.use(notFound);
app.use(errorHandler);

async function startServer() {
  validateJwtSecret();
  await connectDB();
  startMembershipReminder();
  const port = Number(process.env.PORT) || 5000;
  return app.listen(port, () => console.log(`Gym Management API listening on port ${port}`));
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Server startup failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer };