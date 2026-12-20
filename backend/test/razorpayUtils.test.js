const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { priceToPaise, verifyRazorpaySignature } = require('../utils/razorpayUtils');

test('converts plan prices from rupees to integer paise', () => {
  assert.equal(priceToPaise(10), 1000);
  assert.equal(priceToPaise(10.55), 1055);
  assert.throws(() => priceToPaise(0), RangeError);
});

test('accepts a valid Razorpay HMAC signature and rejects invalid input', () => {
  const secret = 'test-secret';
  const orderId = 'order_example';
  const paymentId = 'pay_example';
  const signature = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const tamperedSignature = `${signature[0] === '0' ? '1' : '0'}${signature.slice(1)}`;

  assert.equal(verifyRazorpaySignature(orderId, paymentId, signature, secret), true);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, tamperedSignature, secret), false);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, 'not-a-signature', secret), false);
});
