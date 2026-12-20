const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { Transform, Writable } = require('node:stream');
const { Transform: Json2CsvTransform } = require('json2csv');
const Attendance = require('../models/Attendance');
const AttendanceReport = require('../models/AttendanceReport');
const AppError = require('./appError');

const MAX_STORED_REPORT_BYTES = 12 * 1024 * 1024;

async function createMonthlyAttendanceReport(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const cursor = Attendance.find({ date: { $gte: start, $lt: end } })
    .populate('member', 'name email')
    .populate('trainer', 'name')
    .populate('gymClass', 'name date startTime')
    .cursor();
  const directory = path.resolve(__dirname, '..', 'exports');
  const filename = `attendance-${year}-${String(month).padStart(2, '0')}.csv`;
  const outputPath = path.join(directory, filename);
  const chunks = [];
  let reportBytes = 0;
  const fields = ['memberName', 'memberEmail', 'className', 'classDate', 'startTime', 'trainerName', 'attendanceDate', 'status'];
  let recordCount = 0;
  const flattenAttendance = new Transform({
    objectMode: true,
    transform(record, _encoding, callback) {
      recordCount += 1;
      callback(null, {
        memberName: record.member?.name || '',
        memberEmail: record.member?.email || '',
        className: record.gymClass?.name || '',
        classDate: record.gymClass?.date ? record.gymClass.date.toISOString() : '',
        startTime: record.gymClass?.startTime || '',
        trainerName: record.trainer?.name || '',
        attendanceDate: record.date.toISOString(),
        status: record.status
      });
    }
  });
  const csvTransform = new Json2CsvTransform({ fields }, { objectMode: true });
  let output;
  if (process.env.VERCEL) {
    output = new Writable({
      write(chunk, _encoding, callback) {
        reportBytes += chunk.length;
        if (reportBytes > MAX_STORED_REPORT_BYTES) {
          callback(new AppError('Monthly attendance report exceeds the MongoDB storage limit', 413));
          return;
        }
        chunks.push(Buffer.from(chunk));
        callback();
      }
    });
  } else {
    await fs.promises.mkdir(directory, { recursive: true });
    output = fs.createWriteStream(outputPath);
  }
  await pipeline(cursor, flattenAttendance, csvTransform, output);

  if (process.env.VERCEL) {
    const report = {
      filename,
      csvContent: Buffer.concat(chunks).toString('utf8'),
      recordCount
    };
    try {
      await AttendanceReport.findOneAndUpdate(
        { year, month },
        { $set: report },
        { upsert: true, new: true, runValidators: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      await AttendanceReport.findOneAndUpdate({ year, month }, { $set: report }, { new: true, runValidators: true });
    }
  }
  return { filename, outputPath: process.env.VERCEL ? null : outputPath, recordCount };
}

module.exports = { createMonthlyAttendanceReport };