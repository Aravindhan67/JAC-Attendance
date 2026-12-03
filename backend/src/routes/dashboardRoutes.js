const express = require('express');
const router = express.Router();
const {
  getAdminDashboardStats,
  getPayrollSummary,
  getAuditLogs,
  getFullAnalytics,
} = require('../controllers/dashboardController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

router.get('/admin', protect, requireAdmin, getAdminDashboardStats);
router.get('/payroll', protect, requireAdmin, getPayrollSummary);
router.get('/audit-logs', protect, requireAdmin, getAuditLogs);
router.get('/analytics', protect, requireAdmin, getFullAnalytics);

module.exports = router;
