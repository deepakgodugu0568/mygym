const express = require('express');
const { body, param } = require('express-validator');
const planController = require('../controllers/planController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.post('/', protect, authorize('admin'),
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('price').isFloat({ min: 1 }),
  body('duration').isInt({ min: 1 }),
  body('features').optional().isArray(),
  body('features.*').optional().isString().isLength({ max: 200 }),
  body('status').optional().isIn(['active', 'inactive']),
  validateRequest,
  planController.create
);
router.get('/', (req, res, next) => {
  if (req.headers.authorization) return protect(req, res, next);
  return next();
}, planController.list);
router.get('/:id',
  (req, res, next) => {
    if (req.headers.authorization) return protect(req, res, next);
    return next();
  },
  param('id').isMongoId(), validateRequest, planController.get
);
router.put('/:id', protect, authorize('admin'),
  param('id').isMongoId(),
  body('name').optional().trim().notEmpty().isLength({ max: 100 }),
  body('description').optional().isString().isLength({ max: 2000 }),
  body('price').optional().isFloat({ min: 1 }),
  body('duration').optional().isInt({ min: 1 }),
  body('features').optional().isArray(),
  body('features.*').optional().isString().isLength({ max: 200 }),
  body('status').optional().isIn(['active', 'inactive']),
  validateRequest,
  planController.update
);
router.delete('/:id', protect, authorize('admin'), param('id').isMongoId(), validateRequest, planController.remove);

module.exports = router;