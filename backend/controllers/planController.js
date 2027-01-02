const Plan = require('../models/Plan');
const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');

exports.create = asyncHandler(async (req, res) => {
  const { name, description, price, duration, features, status } = req.body;
  try {
    const plan = await Plan.create({ name, description, price, duration, features, status });
    res.status(201).json({ success: true, message: 'Plan created', data: { plan } });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError('A plan with this name already exists', 409);
    }
    throw error;
  }
});

exports.list = asyncHandler(async (req, res) => {
  const filter = req.user?.role === 'admin' && req.query.status ? { status: req.query.status } : { status: 'active' };
  const plans = await Plan.find(filter).sort({ price: 1, name: 1 });
  res.json({ success: true, count: plans.length, data: { plans } });
});

exports.get = asyncHandler(async (req, res) => {
  const plan = await Plan.findById(req.params.id);
  if (!plan || (plan.status !== 'active' && req.user?.role !== 'admin')) throw new AppError('Plan not found', 404);
  res.json({ success: true, data: { plan } });
});

exports.update = asyncHandler(async (req, res) => {
  const changes = {};
  ['name', 'description', 'price', 'duration', 'features', 'status'].forEach((key) => {
    if (req.body[key] !== undefined) changes[key] = req.body[key];
  });
  const plan = await Plan.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true });
  if (!plan) throw new AppError('Plan not found', 404);
  res.json({ success: true, message: 'Plan updated', data: { plan } });
});

exports.remove = asyncHandler(async (req, res) => {
  const plan = await Plan.findById(req.params.id);
  if (!plan) throw new AppError('Plan not found', 404);
  if (plan.status === 'inactive') {
    return res.json({ success: true, message: 'Plan is already unavailable' });
  }

  await Payment.deleteMany({ plan: plan._id, status: 'created' });
  plan.status = 'inactive';
  await plan.save();
  res.json({ success: true, message: 'Plan deleted and removed from available memberships' });
});