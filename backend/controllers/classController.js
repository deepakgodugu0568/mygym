const GymClass = require('../models/Class');
const Trainer = require('../models/Trainer');
const Booking = require('../models/Booking');
const Attendance = require('../models/Attendance');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const { isClassUpcoming } = require('../utils/classSchedule');

exports.create = asyncHandler(async (req, res) => {
  if (!await Trainer.exists({ _id: req.body.trainer })) throw new AppError('Trainer not found', 404);
  const { name, description, trainer, date, startTime, endTime, capacity, intensity } = req.body;
  const gymClass = await GymClass.create({ name, description, trainer, date, startTime, endTime, capacity, intensity });
  await gymClass.populate('trainer', 'specialization user');
  res.status(201).json({ success: true, message: 'Class created', data: { gymClass } });
});

exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  const search = req.query.search || req.query.name;
  if (search) filter.name = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (req.query.trainer) filter.trainer = req.query.trainer;
  if (req.query.intensity) filter.intensity = req.query.intensity;
  if (req.query.date) {
    const dateKey = new Date(req.query.date).toISOString().slice(0, 10);
    const day = new Date(`${dateKey}T00:00:00.000Z`);
    const nextDay = new Date(day);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    filter.date = { $gte: day, $lt: nextDay };
  }

  let sort = { date: 1 };
  if (req.query.sort === 'date-desc') sort = { date: -1 };
  if (req.query.sort === 'capacity' || req.query.sort === 'available') sort = { date: 1 };
  let classes = await GymClass.find(filter).populate({ path: 'trainer', populate: { path: 'user', select: 'name' } }).sort(sort);
  classes = classes.filter((gymClass) => isClassUpcoming(gymClass));
  if (req.query.sort === 'capacity' || req.query.sort === 'available') {
    classes.sort((a, b) =>
      (b.capacity - b.bookedCount) - (a.capacity - a.bookedCount) || a.date - b.date
    );
  }
  const data = classes.map((gymClass) => ({
    ...gymClass.toJSON(),
    availableCapacity: Math.max(0, gymClass.capacity - gymClass.bookedCount),
    isUpcoming: true
  }));
  res.json({ success: true, count: data.length, data: { classes: data } });
});

exports.get = asyncHandler(async (req, res) => {
  const gymClass = await GymClass.findById(req.params.id)
    .populate({ path: 'trainer', populate: { path: 'user', select: 'name' } });
  if (!gymClass) throw new AppError('Class not found', 404);
  res.json({ success: true, data: { gymClass, availableCapacity: Math.max(0, gymClass.capacity - gymClass.bookedCount) } });
});

exports.mine = asyncHandler(async (req, res) => {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) throw new AppError('Trainer profile not found', 404);
  const classes = await GymClass.find({ trainer: trainer._id })
    .populate({ path: 'trainer', populate: { path: 'user', select: 'name' } })
    .sort({ date: 1 });
  res.json({ success: true, count: classes.length, data: { classes } });
});

exports.update = asyncHandler(async (req, res) => {
  const current = await GymClass.findById(req.params.id);
  if (!current) throw new AppError('Class not found', 404);
  if (req.body.capacity !== undefined && req.body.capacity < current.bookedCount) {
    throw new AppError('Capacity cannot be lower than the number of existing bookings', 400);
  }
  const updatedStartTime = req.body.startTime || current.startTime;
  const updatedEndTime = req.body.endTime || current.endTime;
  if (updatedEndTime <= updatedStartTime) throw new AppError('Class end time must be after its start time', 400);
  if (req.body.trainer && !await Trainer.exists({ _id: req.body.trainer })) throw new AppError('Trainer not found', 404);
  const changes = {};
  ['name', 'description', 'trainer', 'date', 'startTime', 'endTime', 'capacity', 'intensity'].forEach((key) => {
    if (req.body[key] !== undefined) changes[key] = req.body[key];
  });
  const filter = { _id: req.params.id };
  if (changes.capacity !== undefined) filter.bookedCount = { $lte: changes.capacity };
  const gymClass = await GymClass.findOneAndUpdate(filter, changes, { new: true, runValidators: true }).populate('trainer');
  if (!gymClass && changes.capacity !== undefined) throw new AppError('Capacity cannot be lower than the number of existing bookings', 409);
  if (!gymClass) throw new AppError('Class not found', 404);
  res.json({ success: true, message: 'Class updated', data: { gymClass } });
});

exports.remove = asyncHandler(async (req, res) => {
  const gymClass = await GymClass.findById(req.params.id);
  if (!gymClass) throw new AppError('Class not found', 404);
  if (await Booking.exists({ gymClass: gymClass._id }) || await Attendance.exists({ gymClass: gymClass._id })) {
    throw new AppError('Class has bookings or attendance and cannot be deleted', 409);
  }
  await gymClass.deleteOne();
  res.json({ success: true, message: 'Class deleted' });
});