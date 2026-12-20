const cron = require('node-cron');
const fs = require('node:fs/promises');
const path = require('node:path');
const Membership = require('../models/Membership');

const logsDirectory = path.resolve(__dirname, '..', 'logs');

async function writeReminderOnce(membership, reminderDate) {
  const filename = `membership-${membership._id}-${reminderDate}.json`;
  const entry = {
    membershipId: String(membership._id),
    memberId: String(membership.user),
    expiresAt: membership.endDate,
    reminderDate,
    generatedAt: new Date().toISOString()
  };
  try {
    await fs.writeFile(path.join(logsDirectory, filename), `${JSON.stringify(entry)}\n`, { flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
}

async function checkExpiringMemberships() {
  await fs.mkdir(logsDirectory, { recursive: true });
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