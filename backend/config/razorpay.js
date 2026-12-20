const Razorpay = require('razorpay');
const AppError = require('../utils/appError');

function createRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new AppError('Razorpay is not configured. Add its test API keys to backend/.env.', 503);
  }
  return { keyId, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
}

module.exports = createRazorpayClient;
