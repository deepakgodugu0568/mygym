const mongoose = require('mongoose');

const membershipSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
  payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  status: { type: String, enum: ['active', 'expired', 'cancelled'], default: 'active', index: true },
  receiptPath: { type: String, default: '' },
  receiptData: { type: mongoose.Schema.Types.Mixed, default: null, select: false }
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.receiptData;
      return result;
    }
  }
});

membershipSchema.pre('validate', function validateDateRange() {
  if (this.startDate && this.endDate && this.endDate <= this.startDate) {
    this.invalidate('endDate', 'Membership end date must be after its start date');
  }
});

membershipSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('Membership', membershipSchema);