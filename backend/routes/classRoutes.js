const express = require('express');
const { body, param, query } = require('express-validator');
const classController = require('../controllers/classController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.get('/my-classes', protect, authorize('trainer'), classController.mine);
router.get('/',
  query('trainer').optional().isMongoId(),
  query('date').optional().isISO8601(),
  query('intensity').optional().isIn(['low', 'medium', 'high']),
  query('sort').optional().isIn(['date', 'date-desc', 'capacity', 'available']),
  query('search').optional().isString().isLength({ max: 120 }),
  query('name').optional().isString().isLength({ max: 120 }),
  validateRequest,
  classController.list
);
router.get('/:id', param('id').isMongoId(), validateRequest, classController.get);
router.post('/', protect, authorize('admin'),
  body('name').trim().notEmpty().isLength({ max: 120 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('trainer').isMongoId(),
  body('date').isISO8601().toDate(),
  body('startTime').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('endTime').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('capacity').isInt({ min: 1 }),
  body('intensity').optional().isIn(['low', 'medium', 'high']),
  validateRequest,
  classController.create
);
router.put('/:id', protect, authorize('admin'),
  param('id').isMongoId(),
  body('name').optional().trim().notEmpty().isLength({ max: 120 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('trainer').optional().isMongoId(),
  body('date').optional().isISO8601().toDate(),
  body('startTime').optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('endTime').optional().matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('capacity').optional().isInt({ min: 1 }),
  body('intensity').optional().isIn(['low', 'medium', 'high']),
  validateRequest,
  classController.update
);
router.delete('/:id', protect, authorize('admin'), param('id').isMongoId(), validateRequest, classController.remove);

module.exports = router;