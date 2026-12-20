const mongoose = require('mongoose');

const classSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  trainer: { type: mongoose.Schema.Types.ObjectId, ref: 'Trainer', required: true, index: true },
  date: { type: Date, required: true, index: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  capacity: { type: Number, required: true, min: 1 },
  bookedCount: { type: Number, min: 0, default: 0 },
  intensity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' }
}, { timestamps: true });

classSchema.pre('validate', function validateTimeRange() {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'Class end time must be after its start time');
  }
});

module.exports = mongoose.model('GymClass', classSchema);