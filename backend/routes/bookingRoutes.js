const express = require('express');
const { body, param } = require('express-validator');
const bookingController = require('../controllers/bookingController');
const protect = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validateRequest = require('../utils/validators');

const router = express.Router();
router.use(protect);
router.post('/', authorize('member'), body('gymClass').isMongoId(), validateRequest, bookingController.create);
router.get('/my-bookings', authorize('member'), bookingController.mine);
router.get('/', authorize('admin', 'trainer'), bookingController.list);
router.put('/:id/cancel', authorize('admin', 'member'), param('id').isMongoId(), validateRequest, bookingController.cancel);
router.delete('/:id', authorize('admin'), param('id').isMongoId(), validateRequest, bookingController.remove);

module.exports = router;