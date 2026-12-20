const cron = require('node-cron');
const Membership = require('../models/Membership');
const MembershipReminder = require('../models/MembershipReminder');

async function writeReminderOnce(membership, reminderDate) {
  try {
    await MembershipReminder.create({
      membership: membership._id,
      member: membership.user,
      expiresAt: membership.endDate,
      reminderDate
    });
    return true;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}

async function checkExpiringMemberships() {
  const now = new Date();
  await Membership.updateMany({ status: 'active', endDate: { $lte: now } }, { $set: { status: 'expired' } });
  const reminderLimit = new Date(now);
  reminderLimit.setDate(reminderLimit.getDate() + 7);
  const memberships = await Membership.find({
    status: 'active',
    endDate: { $gt: now, $lte: reminderLimit }
  }).select('_id user endDate');
  const reminderDate = now.toISOString().slice(0, 10);
  let written = 0;
  for (const membership of memberships) {
    if (await writeReminderOnce(membership, reminderDate)) written += 1;
  }
  return written;
}

function startMembershipReminder() {
  return cron.schedule('0 9 * * *', () => {
    checkExpiringMemberships().catch((error) => console.error('Membership reminder job failed:', error));
  });
}

module.exports = { checkExpiringMemberships, startMembershipReminder };