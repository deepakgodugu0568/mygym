const fs = require('node:fs/promises');
const path = require('node:path');

const receiptsDirectory = path.resolve(__dirname, '..', 'receipts');

async function generateReceipt(membership, user, plan, payment) {
  await fs.mkdir(receiptsDirectory, { recursive: true });
  const receipt = {
    receiptId: String(membership._id),
    member: { id: String(user._id), name: user.name, email: user.email },
    plan: { id: String(plan._id), name: plan.name, price: plan.price, duration: plan.duration },
    ...(payment ? { payment } : {}),
    startDate: membership.startDate,
    endDate: membership.endDate,
    generatedAt: new Date().toISOString()
  };
  const filename = `${membership._id}.json`;
  await fs.writeFile(path.join(receiptsDirectory, filename), `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx' });
  return path.join('receipts', filename);
}

async function readReceipt(membershipId) {
  const filename = path.join(receiptsDirectory, `${membershipId}.json`);
  const contents = await fs.readFile(filename, 'utf8');
  return JSON.parse(contents);
}

module.exports = { generateReceipt, readReceipt };