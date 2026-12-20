const mongoose = require('mongoose');

const attendanceReportSchema = new mongoose.Schema({
  year: { type: Number, required: true },
  month: { type: Number, required: true, min: 1, max: 12 },
  filename: { type: String, required: true, unique: true },
  csvContent: { type: String, required: true },
  recordCount: { type: Number, required: true, min: 0 }
}, { timestamps: true });

attendanceReportSchema.index({ year: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('AttendanceReport', attendanceReportSchema);
