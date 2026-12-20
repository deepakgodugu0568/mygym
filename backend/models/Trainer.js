const mongoose = require('mongoose');

const trainerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  specialization: { type: String, required: true, trim: true, maxlength: 120 },
  experience: { type: Number, min: 0, default: 0 },
  availability: { type: [String], default: [] },
  description: { type: String, trim: true, maxlength: 2000, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Trainer', trainerSchema);