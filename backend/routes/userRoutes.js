const express = require('express');
const { body, param } = require('express-validator');
const userController = require('../controllers/userController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.use(protect, authorize('admin'));
router.get('/', userController.list);
router.post('/',
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('phone').optional().isString().isLength({ max: 30 }),
  body('role').optional().isIn(['admin', 'trainer', 'member']),
  validateRequest,
  userController.create
);
router.get('/:id', param('id').isMongoId(), validateRequest, userController.get);
router.put('/:id',
  param('id').isMongoId(),
  body('name').optional().trim().notEmpty().isLength({ max: 100 }),
  body('email').optional().trim().isEmail().normalizeEmail(),
  body('password').optional().isLength({ min: 8 }),
  body('phone').optional().isString().isLength({ max: 30 }),
  body('role').optional().isIn(['admin', 'trainer', 'member']),
  validateRequest,
  userController.update
);
router.delete('/:id', param('id').isMongoId(), validateRequest, userController.remove);

module.exports = router;