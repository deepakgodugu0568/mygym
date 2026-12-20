const User = require('../models/User');
const Trainer = require('../models/Trainer');
const Membership = require('../models/Membership');
const Booking = require('../models/Booking');
const Attendance = require('../models/Attendance');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');

exports.list = asyncHandler(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ success: true, count: users.length, data: { users } });
});

exports.get = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  res.json({ success: true, data: { user } });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = 'member' } = req.body;
  if (!['admin', 'trainer', 'member'].includes(role)) throw new AppError('Invalid user role', 400);
  const user = await User.create({ name, email, password, phone, role });
  res.status(201).json({ success: true, message: 'User created', data: { user } });
});

exports.update = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('+password');
  if (!user) throw new AppError('User not found', 404);
  ['name', 'email', 'phone', 'role', 'password'].forEach((field) => {
    if (req.body[field] !== undefined) user[field] = req.body[field];
  });
  await user.save();
  res.json({ success: true, message: 'User updated', data: { user } });
});

exports.remove = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  const references = await Promise.all([
    Trainer.exists({ user: user._id }),
    Membership.exists({ user: user._id }),
    Booking.exists({ member: user._id }),
    Attendance.exists({ $or: [{ member: user._id }, { trainer: user._id }] })
  ]);
  if (references.some(Boolean)) throw new AppError('User has related gym records and cannot be deleted', 409);
  await user.deleteOne();
  res.json({ success: true, message: 'User deleted' });
});