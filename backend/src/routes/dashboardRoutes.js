const express = require('express');
const router = express.Router();
const {
  getAdminDashboardStats,
  getPayrollSummary,
  getAuditLogs,
  getFullAnalytics,
  getMyPayslip,
  getStudioSettings,
  updateStudioSettings,
  triggerDailyDigest,
} = require('../controllers/dashboardController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

router.get('/my-payslip', protect, getMyPayslip);
router.get('/admin', protect, requireAdmin, getAdminDashboardStats);
router.get('/payroll', protect, requireAdmin, getPayrollSummary);
router.get('/audit-logs', protect, requireAdmin, getAuditLogs);
router.get('/analytics', protect, requireAdmin, getFullAnalytics);
router.get('/settings', protect, requireAdmin, getStudioSettings);
router.put('/settings', protect, requireAdmin, updateStudioSettings);
router.post('/send-digest', protect, requireAdmin, triggerDailyDigest);

module.exports = router;
