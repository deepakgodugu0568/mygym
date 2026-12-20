require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');
const mongoose = require('mongoose');

async function createAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_PHONE } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 8 characters) in backend/.env.');
  }
  await connectDB();
  if (await User.exists({ email: ADMIN_EMAIL.toLowerCase() })) {
    throw new Error('An account with ADMIN_EMAIL already exists; no account was changed.');
  }
  const admin = await User.create({
    name: ADMIN_NAME,
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    phone: ADMIN_PHONE,
    role: 'admin'
  });
  console.log(`Created admin account ${admin.email}`);
}

createAdmin()
  .catch((error) => {
    console.error('Admin provisioning failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
