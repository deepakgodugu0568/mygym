const test = require('node:test');
const assert = require('node:assert/strict');
const { getClassStartDate, isClassUpcoming } = require('../utils/classSchedule');

test('class schedule identifies a past class as not upcoming', () => {
  const gymClass = {
    date: new Date('2026-12-31T00:00:00.000Z'),
    startTime: '09:00'
  };
  const now = new Date(2026, 11, 31, 10, 0);

  assert.equal(isClassUpcoming(gymClass, now), false);
  assert.equal(getClassStartDate(gymClass).getHours(), 9);
});

test('class schedule identifies a later class as upcoming', () => {
  const gymClass = {
    date: new Date('2026-12-31T00:00:00.000Z'),
    startTime: '11:30'
  };
  const now = new Date(2026, 11, 31, 10, 0);

  assert.equal(isClassUpcoming(gymClass, now), true);
});
