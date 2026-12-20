const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  gymClass: { type: mongoose.Schema.Types.ObjectId, ref: 'GymClass', required: true, index: true },
  trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  date: { type: Date, default: Date.now },
  status: { type: String, enum: ['present', 'absent'], default: 'present' }
}, { timestamps: true });

attendanceSchema.index({ member: 1, gymClass: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);