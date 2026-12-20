const express = require('express');
const { body, param } = require('express-validator');
const membershipController = require('../controllers/membershipController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.use(protect);
router.post('/', authorize('admin'),
  body('plan').isMongoId(),
  body('user').isMongoId(),
  body('startDate').optional().isISO8601().toDate(),
  validateRequest,
  membershipController.create
);
router.get('/my-membership', authorize('member'), membershipController.mine);
router.get('/:id/receipt', authorize('admin', 'member'), param('id').isMongoId(), validateRequest, membershipController.getReceipt);
router.get('/', authorize('admin', 'member'), membershipController.list);
router.put('/:id', authorize('admin'),
  param('id').isMongoId(),
  body('status').optional().isIn(['active', 'expired', 'cancelled']),
  body('startDate').optional().isISO8601().toDate(),
  body('endDate').optional().isISO8601().toDate(),
  validateRequest,
  membershipController.update
);
router.delete('/:id', authorize('admin'), param('id').isMongoId(), validateRequest, membershipController.remove);

module.exports = router;