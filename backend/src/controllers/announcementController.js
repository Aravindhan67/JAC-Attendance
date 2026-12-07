const Announcement = require('../models/Announcement');
const Holiday = require('../models/Holiday');
const { logAudit } = require('../utils/auditLogger');

const TIMEZONE = 'Asia/Kolkata';

const getTodayDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(date);

// @desc Get active announcements + upcoming 14-day holidays for employee/admin dashboard
// @route GET /api/announcements/active
exports.getActiveNotices = async (req, res) => {
  try {
    const now = new Date();
    const todayStr = getTodayDateString(now);
    const in14Days = new Date(now.getTime() + 14 * 86400000);
    const in14Str = getTodayDateString(in14Days);

    const [announcements, upcomingHolidays] = await Promise.all([
      Announcement.find({
        active: true,
        $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
      })
        .sort({ priority: -1, createdAt: -1 })
        .limit(10),
      Holiday.find({
        date: { $gte: todayStr, $lte: in14Str },
      }).sort({ date: 1 }),
    ]);

    res.json({
      success: true,
      data: {
        announcements,
        upcomingHolidays,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get all announcements
// @route GET /api/announcements
exports.getAllAnnouncements = async (req, res) => {
  try {
    const list = await Announcement.find().sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, count: list.length, data: list });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Create announcement
// @route POST /api/announcements
exports.createAnnouncement = async (req, res) => {
  try {
    const { title, message, priority, expiresAt } = req.body;
    if (!title || !message) {
      return res.status(400).json({ success: false, message: 'Title and message are required' });
    }

    const doc = await Announcement.create({
      title: String(title).trim(),
      message: String(message).trim(),
      priority: priority === 'important' ? 'important' : 'normal',
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user._id,
    });

    logAudit({
      actor: req.user,
      action: 'Published Announcement',
      entityType: 'Announcement',
      entityId: doc._id,
      details: doc.title,
    });

    res.status(201).json({ success: true, message: 'Announcement published', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Delete announcement
// @route DELETE /api/announcements/:id
exports.deleteAnnouncement = async (req, res) => {
  try {
    const doc = await Announcement.findByIdAndDelete(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }
    logAudit({
      actor: req.user,
      action: 'Deleted Announcement',
      entityType: 'Announcement',
      entityId: doc._id,
      details: doc.title,
    });
    res.json({ success: true, message: 'Announcement deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
