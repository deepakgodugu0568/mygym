const mongoose = require('mongoose');

const membershipReminderSchema = new mongoose.Schema({
  membership: { type: mongoose.Schema.Types.ObjectId, ref: 'Membership', required: true },
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true },
  reminderDate: { type: String, required: true }
}, { timestamps: true });

membershipReminderSchema.index({ membership: 1, reminderDate: 1 }, { unique: true });

module.exports = mongoose.model('MembershipReminder', membershipReminderSchema);
