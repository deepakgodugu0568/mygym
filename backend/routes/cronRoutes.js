const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const connectDB = require('../config/db');
const { checkExpiringMemberships } = require('../jobs/membershipReminder');

const router = express.Router();

router.get('/membership-reminders', asyncHandler(async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) throw new AppError('Scheduled reminders are not configured', 503);
  if (req.get('authorization') !== `Bearer ${cronSecret}`) {
    throw new AppError('Authentication required', 401);
  }

  await connectDB();
  const remindersCreated = await checkExpiringMemberships();
  res.json({
    success: true,
    message: 'Membership expiration reminders checked',
    data: { remindersCreated }
  });
}));

module.exports = router;
