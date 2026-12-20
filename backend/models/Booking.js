const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  gymClass: { type: mongoose.Schema.Types.ObjectId, ref: 'GymClass', required: true, index: true },
  bookingDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['booked', 'cancelled'], default: 'booked', index: true }
}, { timestamps: true });

bookingSchema.index({ member: 1, gymClass: 1 }, { unique: true });

module.exports = mongoose.model('Booking', bookingSchema);