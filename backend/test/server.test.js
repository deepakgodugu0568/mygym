const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
process.env.CRON_SECRET = 'test-only-cron-secret';
const { app } = require('../server');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('status endpoint returns the documented success payload', async () => {
  const response = await fetch(`${baseUrl}/api/status`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await response.json(), {
    success: true,
    message: 'Gym Management System is running successfully'
  });
});

test('serves the frontend homepage from the Express app', async () => {
  const response = await fetch(`${baseUrl}/index.html`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Northstar Fitness/);
});

test('root deployment entry serves the backend Express application', async () => {
  const deploymentApp = require('../../server');
  const deploymentServer = deploymentApp.listen(0, '127.0.0.1');

  await new Promise((resolve, reject) => {
    deploymentServer.once('listening', resolve);
    deploymentServer.once('error', reject);
  });

  try {
    const response = await fetch(`http://127.0.0.1:${deploymentServer.address().port}/api/status`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      message: 'Gym Management System is running successfully'
    });
  } finally {
    await new Promise((resolve, reject) => {
      deploymentServer.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('unknown API routes return a JSON 404 response', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.equal(payload.success, false);
  assert.match(payload.message, /Route not found/);
});

test('invalid registration input returns structured validation errors', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '', email: 'not-an-email', password: 'short', role: 'admin' })
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.success, false);
  assert.equal(payload.message, 'Request validation failed');
  assert.ok(payload.errors.length > 0);
});

test('protected profile rejects requests without a token', async () => {
  const response = await fetch(`${baseUrl}/api/auth/profile`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Authentication required' });
});

test('protected profile rejects an invalid token with a JSON error', async () => {
  const response = await fetch(`${baseUrl}/api/auth/profile`, {
    headers: { Authorization: 'Bearer invalid-token' }
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Invalid authentication token' });
});

test('profile updates require authentication', async () => {
  const response = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Updated Name', phone: '1234567890' })
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Authentication required' });
});

test('Razorpay order creation rejects requests without member authentication', async () => {
  const response = await fetch(`${baseUrl}/api/payments/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan: '507f1f77bcf86cd799439011' })
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Authentication required' });
});

test('pending payment lookup rejects requests without member authentication', async () => {
  const response = await fetch(`${baseUrl}/api/payments/pending`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Authentication required' });
});

test('scheduled reminder endpoint rejects requests without the cron secret', async () => {
  const response = await fetch(`${baseUrl}/api/cron/membership-reminders`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: 'Authentication required' });
});
