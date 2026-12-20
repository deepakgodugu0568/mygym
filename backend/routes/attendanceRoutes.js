const express = require('express');
const { body, query } = require('express-validator');
const attendanceController = require('../controllers/attendanceController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.use(protect);
router.get('/my-attendance', authorize('member'), attendanceController.mine);
router.get('/report', authorize('admin'),
  query('year').optional().isInt({ min: 2000, max: 9999 }),
  query('month').optional().isInt({ min: 1, max: 12 }),
  validateRequest,
  attendanceController.exportMonthly
);
router.get('/report/:filename', authorize('admin'), attendanceController.downloadMonthlyReport);
router.post('/', authorize('trainer'),
  body('member').isMongoId(),
  body('gymClass').isMongoId(),
  body('status').optional().isIn(['present', 'absent']),
  validateRequest,
  attendanceController.create
);
router.get('/', authorize('admin', 'trainer'), attendanceController.list);

module.exports = router;