const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const protect = require('../middleware/authMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts; try again later' }
});

router.post('/register',
  authLimiter,
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }),
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Password must contain at least 8 characters'),
  body('phone').optional().isString().isLength({ max: 30 }),
  validateRequest,
  authController.register
);
router.post('/login',
  authLimiter,
  body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Password is required'),
  validateRequest,
  authController.login
);
router.get('/profile', protect, authController.profile);
router.put('/profile',
  protect,
  body('name').optional().trim().notEmpty().isLength({ max: 100 }),
  body('phone').optional({ values: 'falsy' }).isString().isLength({ max: 30 }),
  body('profilePictureData').optional({ values: 'falsy' }).isString().isLength({ max: 700000 }),
  body('profilePictureType').optional({ values: 'falsy' }).isString().isLength({ max: 50 }),
  validateRequest,
  authController.updateProfile
);

module.exports = router;