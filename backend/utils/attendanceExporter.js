const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const { Transform: Json2CsvTransform } = require('json2csv');
const Attendance = require('../models/Attendance');

async function createMonthlyAttendanceReport(year, month) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const cursor = Attendance.find({ date: { $gte: start, $lt: end } })
    .populate('member', 'name email')
    .populate('trainer', 'name')
    .populate('gymClass', 'name date startTime')
    .cursor();
  const directory = path.resolve(__dirname, '..', 'exports');
  await fs.promises.mkdir(directory, { recursive: true });
  const filename = `attendance-${year}-${String(month).padStart(2, '0')}.csv`;
  const outputPath = path.join(directory, filename);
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
  // pipeline propagates read, transform, and file-write errors and closes every stream.
  await pipeline(cursor, flattenAttendance, csvTransform, fs.createWriteStream(outputPath));
  return { filename, outputPath, recordCount };
}

module.exports = { createMonthlyAttendanceReport };