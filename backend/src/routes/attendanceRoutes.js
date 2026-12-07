const express = require('express');
const router = express.Router();
const {
  clockIn,
  clockOut,
  getTodayStatus,
  getMyHistory,
  getAllAttendance,
  getTodayFeed,
  updateAttendance,
  manualCheckIn,
  getPendingRegularizeRequests,
  reviewRegularizeRequest,
  bulkReviewRegularizeRequests,
  getEmployeeAttendanceReport,
} = require('../controllers/attendanceController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

// Employee routes
router.post('/clock-in', protect, clockIn);
router.post('/clock-out', protect, clockOut);
router.get('/today', protect, getTodayStatus);
router.get('/my-history', protect, getMyHistory);

// Admin routes
router.get('/all', protect, requireAdmin, getAllAttendance);
router.get('/report/employee/:userId', protect, requireAdmin, getEmployeeAttendanceReport);
router.get('/today-feed', protect, requireAdmin, getTodayFeed);
router.get('/regularize/pending', protect, requireAdmin, getPendingRegularizeRequests);
router.post('/regularize/bulk-review', protect, requireAdmin, bulkReviewRegularizeRequests);
router.put('/regularize/:id/review', protect, requireAdmin, reviewRegularizeRequest);
router.post('/manual-checkin', protect, requireAdmin, manualCheckIn);
router.put('/:id', protect, requireAdmin, updateAttendance);

module.exports = router;

