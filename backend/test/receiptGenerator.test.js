const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Membership = require('../models/Membership');
const { generateReceipt, readReceipt } = require('../utils/receiptGenerator');

test('stores receipt data in a serverless-compatible form without relying on local files', async () => {
  const previousVercelValue = process.env.VERCEL;
  process.env.VERCEL = '1';
  try {
    const membership = {
      _id: '507f1f77bcf86cd799439011',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-01-31T00:00:00.000Z')
    };
    const generated = await generateReceipt(
      membership,
      { _id: '507f1f77bcf86cd799439012', name: 'Test Member', email: 'member@example.com' },
      { _id: '507f1f77bcf86cd799439013', name: 'Monthly', price: 100, duration: 30 }
    );

    assert.equal(generated.receiptPath, '');
    assert.equal(generated.receiptData.receiptId, membership._id);
    assert.deepEqual(await readReceipt({ ...membership, receiptData: generated.receiptData }), generated.receiptData);
  } finally {
    if (previousVercelValue === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercelValue;
  }
});

test('never includes embedded receipt data in normal membership JSON', () => {
  const membership = new Membership({
    user: new mongoose.Types.ObjectId(),
    plan: new mongoose.Types.ObjectId(),
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2026-01-31T00:00:00.000Z'),
    receiptData: { member: { email: 'private@example.com' } }
  });

  assert.equal(JSON.stringify(membership).includes('private@example.com'), false);
});
