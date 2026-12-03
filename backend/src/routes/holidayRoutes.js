const express = require('express');
const router = express.Router();
const { getHolidays, createHoliday, deleteHoliday } = require('../controllers/holidayController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

router.get('/', protect, getHolidays);
router.post('/', protect, requireAdmin, createHoliday);
router.delete('/:id', protect, requireAdmin, deleteHoliday);

module.exports = router;
