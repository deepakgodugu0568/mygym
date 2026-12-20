const express = require('express');
const { body, param } = require('express-validator');
const trainerController = require('../controllers/trainerController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.get('/', trainerController.list);
router.get('/:id', param('id').isMongoId(), validateRequest, trainerController.get);
router.post('/', protect, authorize('admin'),
  body('user').optional().isMongoId(),
  body('name').if(body('user').not().exists()).trim().notEmpty().isLength({ max: 100 }),
  body('email').if(body('user').not().exists()).trim().isEmail().normalizeEmail(),
  body('password').if(body('user').not().exists()).isLength({ min: 8 }),
  body('phone').optional().isString().isLength({ max: 30 }),
  body('specialization').trim().notEmpty().isLength({ max: 120 }),
  body('experience').optional().isFloat({ min: 0 }),
  body('availability').optional().isArray(),
  body('availability.*').optional().isString().isLength({ max: 80 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  validateRequest,
  trainerController.create
);
router.put('/:id', protect, authorize('admin'),
  param('id').isMongoId(),
  body('name').optional().trim().notEmpty().isLength({ max: 100 }),
  body('email').optional().trim().isEmail().normalizeEmail(),
  body('password').optional().isLength({ min: 8 }),
  body('phone').optional().isString().isLength({ max: 30 }),
  body('specialization').optional().trim().notEmpty().isLength({ max: 120 }),
  body('experience').optional().isFloat({ min: 0 }),
  body('availability').optional().isArray(),
  body('description').optional().isString().isLength({ max: 2000 }),
  validateRequest,
  trainerController.update
);
router.delete('/:id', protect, authorize('admin'), param('id').isMongoId(), validateRequest, trainerController.remove);

module.exports = router;