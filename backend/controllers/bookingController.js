const Booking = require('../models/Booking');
const GymClass = require('../models/Class');
const Membership = require('../models/Membership');
const Trainer = require('../models/Trainer');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const { getClassStartDate } = require('../utils/classSchedule');

exports.create = asyncHandler(async (req, res) => {
  const memberId = req.user._id;
  const now = new Date();
  const membership = await Membership.findOne({
    user: memberId,
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gt: now }
  });
  if (!membership) throw new AppError('An active membership is required to book a class', 403);

  const scheduledClass = await GymClass.findById(req.body.gymClass);
  if (!scheduledClass) throw new AppError('Class not found', 404);
  const startsAt = getClassStartDate(scheduledClass);
  if (!startsAt || startsAt <= now) throw new AppError('Class has already started', 409);

  const gymClass = await GymClass.findOneAndUpdate(
    {
      _id: scheduledClass._id,
      date: scheduledClass.date,
      startTime: scheduledClass.startTime,
      $expr: { $lt: ['$bookedCount', '$capacity'] }
    },
    { $inc: { bookedCount: 1 } },
    { new: true }
  );
  if (!gymClass) {
    throw new AppError('Class schedule changed or the class is fully booked', 409);
  }

  // Reserve a capacity slot atomically, then roll it back if the unique booking insert loses a race.
  let booking;
  try {
    booking = await Booking.findOneAndUpdate(
      { member: memberId, gymClass: gymClass._id, status: 'cancelled' },
      { $set: { status: 'booked', bookingDate: now } },
      { new: true }
    );
    if (!booking) booking = await Booking.create({ member: memberId, gymClass: gymClass._id, bookingDate: now });
  } catch (error) {
    await GymClass.updateOne({ _id: gymClass._id, bookedCount: { $gt: 0 } }, { $inc: { bookedCount: -1 } });
    if (error.code === 11000) throw new AppError('You already have a booking for this class', 409);
    throw error;
  }
  await booking.populate('gymClass');
  res.status(201).json({ success: true, message: 'Class booked', data: { booking } });
});

exports.list = asyncHandler(async (req, res) => {
  let filter = {};
  if (req.user.role === 'trainer') {
    const trainer = await Trainer.findOne({ user: req.user._id });
    if (!trainer) throw new AppError('Trainer profile not found', 404);
    const classes = await GymClass.find({ trainer: trainer._id }).distinct('_id');
    filter = { gymClass: { $in: classes }, status: 'booked' };
  }
  const bookings = await Booking.find(filter).populate('member', 'name email phone')
    .populate({ path: 'gymClass', populate: { path: 'trainer', populate: { path: 'user', select: 'name' } } })
    .sort({ bookingDate: -1 });
  res.json({ success: true, count: bookings.length, data: { bookings } });
});

exports.mine = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ member: req.user._id })
    .populate({ path: 'gymClass', populate: { path: 'trainer', populate: { path: 'user', select: 'name' } } })
    .sort({ bookingDate: -1 });
  res.json({ success: true, count: bookings.length, data: { bookings } });
});

exports.cancel = asyncHandler(async (req, res) => {
  const existing = await Booking.findById(req.params.id).populate('gymClass');
  if (!existing) throw new AppError('Booking not found', 404);
  if (existing.status !== 'booked') throw new AppError('Booking has already been cancelled', 409);
  if (!existing.gymClass) throw new AppError('Class not found', 404);
  if (req.user.role !== 'admin' && String(existing.member) !== String(req.user._id)) {
    throw new AppError('Booking not found', 404);
  }
  const startsAt = getClassStartDate(existing.gymClass);
  if (!startsAt || startsAt <= new Date()) throw new AppError('A past class booking cannot be cancelled', 409);

  const filter = req.user.role === 'admin'
    ? { _id: req.params.id, status: 'booked' }
    : { _id: req.params.id, member: req.user._id, status: 'booked' };
  const booking = await Booking.findOneAndUpdate(filter, { $set: { status: 'cancelled' } }, { new: true });
  if (!booking) {
    const exists = await Booking.exists({ _id: req.params.id, ...(req.user.role === 'admin' ? {} : { member: req.user._id }) });
    if (!exists) throw new AppError('Booking not found', 404);
    throw new AppError('Booking has already been cancelled', 409);
  }
  const capacityUpdate = await GymClass.updateOne(
    { _id: booking.gymClass, bookedCount: { $gt: 0 } },
    { $inc: { bookedCount: -1 } }
  );
  if (!capacityUpdate.modifiedCount) {
    await Booking.updateOne({ _id: booking._id, status: 'cancelled' }, { $set: { status: 'booked' } });
    throw new AppError('Could not update class capacity; booking was not cancelled', 409);
  }
  res.json({ success: true, message: 'Booking cancelled', data: { booking } });
});

exports.remove = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status === 'booked') {
    const result = await GymClass.updateOne({ _id: booking.gymClass, bookedCount: { $gt: 0 } }, { $inc: { bookedCount: -1 } });
    if (!result.modifiedCount) throw new AppError('Could not update class capacity', 409);
  }
  await booking.deleteOne();
  res.json({ success: true, message: 'Booking deleted' });
});