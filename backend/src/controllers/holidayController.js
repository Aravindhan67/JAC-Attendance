const Holiday = require('../models/Holiday');
const { logAudit } = require('../utils/auditLogger');

// @desc Get all company holidays
// @route GET /api/holidays
exports.getHolidays = async (req, res) => {
  try {
    const holidays = await Holiday.find().sort({ date: 1 });
    res.json({ success: true, count: holidays.length, data: holidays });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Add a company/public holiday
// @route POST /api/holidays
exports.createHoliday = async (req, res) => {
  try {
    const { date, name, type } = req.body;
    if (!date || !name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Holiday date and name are required' });
    }

    const cleanDate = String(date).trim().slice(0, 10);
    const existing = await Holiday.findOne({ date: cleanDate });
    if (existing) {
      return res.status(400).json({ success: false, message: `A holiday is already registered for ${cleanDate}` });
    }

    const holiday = await Holiday.create({
      date: cleanDate,
      name: name.trim(),
      type: type || 'Public Holiday',
      createdBy: req.user._id,
    });

    logAudit({
      actor: req.user,
      action: 'Added Holiday',
      entityType: 'Holiday',
      entityId: holiday._id,
      details: `${holiday.name} (${holiday.date})`,
    });

    res.status(201).json({ success: true, message: 'Holiday added successfully', data: holiday });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Delete a holiday
// @route DELETE /api/holidays/:id
exports.deleteHoliday = async (req, res) => {
  try {
    const holiday = await Holiday.findByIdAndDelete(req.params.id);
    if (!holiday) {
      return res.status(404).json({ success: false, message: 'Holiday not found' });
    }

    logAudit({
      actor: req.user,
      action: 'Removed Holiday',
      entityType: 'Holiday',
      entityId: req.params.id,
      details: `${holiday.name} (${holiday.date})`,
    });

    res.json({ success: true, message: 'Holiday removed successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
