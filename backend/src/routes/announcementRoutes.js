const express = require('express');
const router = express.Router();
const {
  getActiveNotices,
  getAllAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
} = require('../controllers/announcementController');
const { protect, requireAdmin } = require('../middleware/authMiddleware');

router.get('/active', protect, getActiveNotices);
router.get('/', protect, requireAdmin, getAllAnnouncements);
router.post('/', protect, requireAdmin, createAnnouncement);
router.delete('/:id', protect, requireAdmin, deleteAnnouncement);

module.exports = router;
