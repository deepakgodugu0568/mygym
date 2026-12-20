const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
  planName: { type: String, required: true },
  durationDays: { type: Number, required: true, min: 1 },
  razorpayOrderId: { type: String, required: true, unique: true },
  razorpayPaymentId: { type: String, unique: true, sparse: true },
  amountPaise: { type: Number, required: true, min: 100 },
  currency: { type: String, required: true, enum: ['INR'], default: 'INR' },
  status: { type: String, required: true, enum: ['created', 'paid'], default: 'created' },
  membership: { type: mongoose.Schema.Types.ObjectId, ref: 'Membership' }
}, { timestamps: true });

paymentSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: 'created' } }
);

module.exports = mongoose.model('Payment', paymentSchema);
