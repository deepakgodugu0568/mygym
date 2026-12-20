const path = require('node:path');
const Attendance = require('../models/Attendance');
const AttendanceReport = require('../models/AttendanceReport');
const Booking = require('../models/Booking');
const GymClass = require('../models/Class');
const Trainer = require('../models/Trainer');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');
const { createMonthlyAttendanceReport } = require('../utils/attendanceExporter');

exports.create = asyncHandler(async (req, res) => {
  const trainer = await Trainer.findOne({ user: req.user._id });
  if (!trainer) throw new AppError('Trainer profile not found', 404);
  const gymClass = await GymClass.findById(req.body.gymClass);
  if (!gymClass) throw new AppError('Class not found', 404);
  if (gymClass.trainer.toString() !== trainer._id.toString()) throw new AppError('You are not assigned to this class', 403);
  const member = await User.findById(req.body.member);
  if (!member || member.role !== 'member') throw new AppError('Member account not found', 404);
  if (!await Booking.exists({ member: req.body.member, gymClass: gymClass._id, status: 'booked' })) {
    throw new AppError('Member does not have an active booking for this class', 400);
  }
  const attendance = await Attendance.create({
    member: req.body.member,
    gymClass: gymClass._id,
    trainer: req.user._id,
    status: req.body.status || 'present'
  });
  await attendance.populate([{ path: 'member', select: 'name email' }, { path: 'gymClass', select: 'name date' }]);
  res.status(201).json({ success: true, message: 'Attendance recorded', data: { attendance } });
});

exports.list = asyncHandler(async (req, res) => {
  let filter = {};
  if (req.user.role === 'trainer') {
    const trainer = await Trainer.findOne({ user: req.user._id });
    if (!trainer) throw new AppError('Trainer profile not found', 404);
    const classes = await GymClass.find({ trainer: trainer._id }).distinct('_id');
    filter = { gymClass: { $in: classes } };
  }
  if (req.query.gymClass) filter.gymClass = req.query.gymClass;
  if (req.query.member && req.user.role === 'admin') filter.member = req.query.member;
  const records = await Attendance.find(filter).populate('member', 'name email')
    .populate('trainer', 'name email').populate('gymClass', 'name date startTime').sort({ date: -1 });
  res.json({ success: true, count: records.length, data: { attendance: records } });
});

exports.mine = asyncHandler(async (req, res) => {
  const records = await Attendance.find({ member: req.user._id })
    .populate('trainer', 'name').populate('gymClass', 'name date startTime').sort({ date: -1 });
  res.json({ success: true, count: records.length, data: { attendance: records } });
});

exports.exportMonthly = asyncHandler(async (req, res) => {
  const current = new Date();
  const year = req.query.year === undefined ? current.getUTCFullYear() : Number(req.query.year);
  const month = req.query.month === undefined ? current.getUTCMonth() + 1 : Number(req.query.month);
  if (!Number.isInteger(year) || year < 2000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new AppError('A valid year and month are required', 400);
  }
  const report = await createMonthlyAttendanceReport(year, month);
  res.json({
    success: true,
    message: 'Monthly attendance report generated',
    data: { filename: report.filename, recordCount: report.recordCount, downloadUrl: `/api/attendance/report/${report.filename}` }
  });
});

exports.downloadMonthlyReport = asyncHandler(async (req, res, next) => {
  if (!/^attendance-\d{4}-(0[1-9]|1[0-2])\.csv$/.test(req.params.filename)) {
    throw new AppError('Invalid report filename', 400);
  }
  if (process.env.VERCEL) {
    const report = await AttendanceReport.findOne({ filename: req.params.filename }).select('filename csvContent');
    if (!report) throw new AppError('Attendance report not found', 404);
    res.type('text/csv').attachment(report.filename).send(report.csvContent);
    return;
  }
  const filePath = path.resolve(__dirname, '..', 'exports', req.params.filename);
  res.download(filePath, req.params.filename, (error) => {
    if (error) next(error);
  });
});