const User = require('../models/User');
const Trainer = require('../models/Trainer');
const GymClass = require('../models/Class');
const Attendance = require('../models/Attendance');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');

exports.create = asyncHandler(async (req, res) => {
  let user;
  let createdUser = false;
  if (req.body.user) {
    user = await User.findById(req.body.user);
    if (!user || user.role !== 'trainer') throw new AppError('A trainer account is required', 400);
  } else {
    const { name, email, password, phone } = req.body;
    user = await User.create({ name, email, password, phone, role: 'trainer' });
    createdUser = true;
  }

  try {
    const trainer = await Trainer.create({
      user: user._id,
      specialization: req.body.specialization,
      experience: req.body.experience,
      availability: req.body.availability,
      description: req.body.description
    });
    const populated = await trainer.populate('user', 'name email phone role');
    res.status(201).json({ success: true, message: 'Trainer created', data: { trainer: populated } });
  } catch (error) {
    if (createdUser) await User.deleteOne({ _id: user._id });
    throw error;
  }
});

exports.list = asyncHandler(async (_req, res) => {
  const trainers = await Trainer.find().populate('user', 'name').sort({ createdAt: -1 });
  res.json({ success: true, count: trainers.length, data: { trainers } });
});

exports.get = asyncHandler(async (req, res) => {
  const trainer = await Trainer.findById(req.params.id).populate('user', 'name');
  if (!trainer) throw new AppError('Trainer not found', 404);
  res.json({ success: true, data: { trainer } });
});

exports.update = asyncHandler(async (req, res) => {
  const changes = {};
  ['specialization', 'experience', 'availability', 'description'].forEach((key) => {
    if (req.body[key] !== undefined) changes[key] = req.body[key];
  });
  const trainer = await Trainer.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true })
    .populate('user', 'name email phone role');
  if (!trainer) throw new AppError('Trainer not found', 404);
  if (req.body.name || req.body.email || req.body.phone || req.body.password) {
    const account = await User.findById(trainer.user._id).select('+password');
    if (!account) throw new AppError('Trainer account not found', 404);
    ['name', 'email', 'phone', 'password'].forEach((key) => {
      if (req.body[key] !== undefined) account[key] = req.body[key];
    });
    await account.save();
    await trainer.populate('user', 'name email phone role');
  }
  res.json({ success: true, message: 'Trainer updated', data: { trainer } });
});

exports.remove = asyncHandler(async (req, res) => {
  const trainer = await Trainer.findById(req.params.id);
  if (!trainer) throw new AppError('Trainer not found', 404);
  if (await GymClass.exists({ trainer: trainer._id })) throw new AppError('Trainer has assigned classes and cannot be deleted', 409);
  if (await Attendance.exists({ trainer: trainer.user })) throw new AppError('Trainer has attendance records and cannot be deleted', 409);
  await Trainer.deleteOne({ _id: trainer._id });
  await User.deleteOne({ _id: trainer.user });
  res.json({ success: true, message: 'Trainer deleted' });
});