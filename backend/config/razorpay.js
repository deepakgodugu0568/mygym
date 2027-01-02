const Razorpay = require('razorpay');
const AppError = require('../utils/appError');

function createRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new AppError('Razorpay is not configured. Add its test API keys to backend/.env.', 503);
  }
  if (!/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId)) {
    throw new AppError('Razorpay key ID is invalid. Update RAZORPAY_KEY_ID in backend/.env.', 503);
  }
  if (keySecret.trim().length < 16) {
    throw new AppError('Razorpay key secret is invalid. Update RAZORPAY_KEY_SECRET in backend/.env.', 503);
  }
  return { keyId, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
}

module.exports = createRazorpayClient;
