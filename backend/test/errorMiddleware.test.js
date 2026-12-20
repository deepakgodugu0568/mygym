const { test } = require('node:test');
const assert = require('node:assert/strict');
const { errorHandler } = require('../middleware/errorMiddleware');
const AppError = require('../utils/appError');

function responseCapture() {
  return {
    headersSent: false,
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };
}

test('exposes safe operational payment configuration errors', () => {
  const response = responseCapture();
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(new AppError('Razorpay keys are missing', 503), {}, response, () => {});
  } finally {
    console.error = originalError;
  }
  assert.equal(response.statusCode, 503);
  assert.equal(response.payload.message, 'Razorpay keys are missing');
});

test('keeps unexpected server error details private', () => {
  const response = responseCapture();
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(new Error('database connection string'), {}, response, () => {});
  } finally {
    console.error = originalError;
  }
  assert.equal(response.statusCode, 500);
  assert.equal(response.payload.message, 'Internal server error');
});
