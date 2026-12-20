const crypto = require('node:crypto');

function priceToPaise(price) {
  const rupees = Number(price);
  if (!Number.isFinite(rupees) || rupees < 1) {
    throw new RangeError('Membership plans must cost at least ₹1.00.');
  }

  const amountPaise = Math.round((rupees + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new RangeError('Membership plan price is outside the supported payment range.');
  }
  return amountPaise;
}

function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  if (![orderId, paymentId, secret].every((value) => typeof value === 'string' && value.length > 0)) return false;
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = crypto.createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const supplied = Buffer.from(signature, 'hex');
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

module.exports = { priceToPaise, verifyRazorpaySignature };
