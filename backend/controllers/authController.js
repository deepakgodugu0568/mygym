const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/appError');

function createToken(user) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not configured');
  return jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const user = await User.create({ name, email, password, phone, role: 'member' });
  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: { user, token: createToken(user) }
  });
});

exports.login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase();
  const user = await User.findOne({ email }).select('+password');
  const validPassword = user ? await bcrypt.compare(String(req.body.password || ''), user.password) : false;
  if (!validPassword) throw new AppError('Invalid email or password', 401);
  res.json({ success: true, message: 'Login successful', data: { user, token: createToken(user) } });
});

exports.profile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const changes = {};
  if (req.body.name !== undefined) changes.name = String(req.body.name).trim();
  if (req.body.phone !== undefined) changes.phone = String(req.body.phone).trim();

  if (req.body.profilePictureData !== undefined) {
    const data = String(req.body.profilePictureData).trim();
    if (data) {
      if (!/^data:image\/(jpeg|png|webp);base64,/i.test(data)) {
        throw new AppError('Profile picture must be a JPEG, PNG, or WebP image', 400);
      }
    }
    changes.profilePictureData = data;
  }
  if (req.body.profilePictureType !== undefined) {
    changes.profilePictureType = String(req.body.profilePictureType).trim();
  }

  const user = await User.findByIdAndUpdate(req.user._id, changes, {
    new: true,
    runValidators: true
  });
  res.json({ success: true, message: 'Profile updated', data: { user } });
});