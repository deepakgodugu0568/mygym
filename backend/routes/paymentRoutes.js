const express = require('express');
const { body } = require('express-validator');
const paymentController = require('../controllers/paymentController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.use(protect, authorize('member'));

router.get('/pending', paymentController.pending);
router.post('/orders',
  body('plan').isMongoId(),
  validateRequest,
  paymentController.createOrder
);
router.post('/test-netbanking',
  body('razorpay_order_id').isString().trim().notEmpty().isLength({ max: 100 }),
  body('bank').isString().trim().notEmpty().isLength({ max: 100 }),
  body('outcome').isIn(['success', 'failed']),
  validateRequest,
  paymentController.testNetBanking
);
router.post('/verify',
  body('razorpay_order_id').isString().trim().notEmpty().isLength({ max: 100 }),
  body('razorpay_payment_id').isString().trim().notEmpty().isLength({ max: 100 }),
  body('razorpay_signature').isHexadecimal().isLength({ min: 64, max: 64 }),
  validateRequest,
  paymentController.verifyPayment
);

module.exports = router;
