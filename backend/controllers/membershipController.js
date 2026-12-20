const Membership = require('../models/Membership');
const Plan = require('../models/Plan');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const activateMembership = require('../services/membershipService');
const { readReceipt } = require('../utils/receiptGenerator');

exports.create = asyncHandler(async (req, res) => {
  const plan = await Plan.findById(req.body.plan);
  if (!plan || plan.status !== 'active') throw new AppError('Active membership plan not found', 404);
  const user = await User.findById(req.body.user);
  if (!user || user.role !== 'member') throw new AppError('Member account not found', 404);

  const membership = await activateMembership({
    user,
    plan,
    startDate: req.body.startDate || new Date()
  });
  res.status(201).json({ success: true, message: 'Membership activated', data: { membership } });
});

exports.list = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { user: req.user._id };
  const memberships = await Membership.find(filter).populate('user', 'name email').populate('plan').sort({ createdAt: -1 });
  res.json({ success: true, count: memberships.length, data: { memberships } });
});

exports.mine = asyncHandler(async (req, res) => {
  const memberships = await Membership.find({ user: req.user._id }).populate('plan').sort({ createdAt: -1 });
  res.json({ success: true, count: memberships.length, data: { memberships } });
});

exports.getReceipt = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
  const membership = await Membership.findOne(filter).select('+receiptData');
  if (!membership) throw new AppError('Membership not found', 404);
  if (!membership.receiptPath && !membership.receiptData) throw new AppError('Receipt is not available', 404);
  try {
    const receipt = await readReceipt(membership);
    res.json({ success: true, data: { receipt } });
  } catch (error) {
    if (error.code === 'ENOENT') throw new AppError('Receipt file is missing', 404);
    throw error;
  }
});

exports.update = asyncHandler(async (req, res) => {
  const current = await Membership.findById(req.params.id);
  if (!current) throw new AppError('Membership not found', 404);
  const changes = {};
  ['status', 'startDate', 'endDate'].forEach((key) => {
    if (req.body[key] !== undefined) changes[key] = req.body[key];
  });
  const updatedStartDate = changes.startDate || current.startDate;
  const updatedEndDate = changes.endDate || current.endDate;
  if (updatedEndDate <= updatedStartDate) throw new AppError('Membership end date must be after its start date', 400);
  const membership = await Membership.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true })
    .populate('user', 'name email').populate('plan');
  res.json({ success: true, message: 'Membership updated', data: { membership } });
});

exports.remove = asyncHandler(async (req, res) => {
  const membership = await Membership.findByIdAndDelete(req.params.id);
  if (!membership) throw new AppError('Membership not found', 404);
  res.json({ success: true, message: 'Membership deleted' });
});