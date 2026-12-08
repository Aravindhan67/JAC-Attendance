const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const StudioSettings = require('../models/StudioSettings');
const { saveBase64Image } = require('../utils/photoStorage');
const { logAudit } = require('../utils/auditLogger');
const {
  getAdminEmails,
  notifyAttendancePunch,
  notifyExceptionRequested,
  notifyExceptionReviewed,
  notifyManualAttendance,
} = require('../utils/emailService');

// Timezone and Cutoff Rules (Asia/Kolkata, UTC+05:30)
const TIMEZONE = 'Asia/Kolkata';

// Helper to get local date string YYYY-MM-DD in Asia/Kolkata
const getTodayDateString = (date = new Date()) => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(date);
};

// Helper to reliably normalize any date format (YYYY-MM-DD, DD/MM/YYYY, ISO) to YYYY-MM-DD
const normalizeDateString = (input) => {
  if (!input) return getTodayDateString();
  const str = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const match = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (match) {
    return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(d);
  }
  return getTodayDateString();
};

// Helper to get current minutes from midnight in Asia/Kolkata
const getLocalTimeParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10) % 24;
  const minute = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
  const second = parseInt(parts.find((p) => p.type === 'second')?.value || '0', 10);
  const totalMinutes = hour * 60 + minute;

  return { hour, minute, second, totalMinutes };
};

// Helper: get employee's check-in grace cutoff (shiftStartTime + 15m) & check-out cutoff (max(19:00, shiftEndTime + 30m))
const SHIFT_GRACE_MINUTES = 15;
const formatMinutesLabel = (mins) => {
  const h24 = Math.floor(mins / 60) % 24;
  const min = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
};
const getShiftGraceRules = (user) => {
  const shiftStr = user?.shiftStartTime || '09:30';
  const [hRaw, mRaw] = String(shiftStr).split(':').map(Number);
  const shiftH = Number.isFinite(hRaw) ? hRaw : 9;
  const shiftM = Number.isFinite(mRaw) ? mRaw : 30;
  const shiftStartMinutes = shiftH * 60 + shiftM;
  const graceCutoffMinutes = shiftStartMinutes + SHIFT_GRACE_MINUTES;
  const cutoffLabel = formatMinutesLabel(graceCutoffMinutes);

  const endStr = user?.shiftEndTime || '18:30';
  const [ehRaw, emRaw] = String(endStr).split(':').map(Number);
  const endH = Number.isFinite(ehRaw) ? ehRaw : 18;
  const endM = Number.isFinite(emRaw) ? emRaw : 30;
  const shiftEndMinutes = endH * 60 + endM;
  const checkOutCutoffMinutes = Math.max(19 * 60, shiftEndMinutes + 30);
  const checkOutCutoffLabel = formatMinutesLabel(checkOutCutoffMinutes);

  return {
    shiftStartMinutes,
    graceCutoffMinutes,
    cutoffLabel,
    shiftEndMinutes,
    checkOutCutoffMinutes,
    checkOutCutoffLabel,
  };
};
// Check-out default cutoff 07:00 PM (19 * 60 = 1140 minutes)
const CLOCK_OUT_CUTOFF_MINUTES = 19 * 60; // 07:00 PM (19:00)

// Monthly Limit for Late Check-In & Forgot Check-In (default 3 per month, configurable per employee)
const MONTHLY_EXCEPTION_LIMIT = 3;
const getUserExceptionLimit = (user) => {
  const val = Number(user?.monthlyExceptionLimit);
  return Number.isFinite(val) && val >= 0 ? val : MONTHLY_EXCEPTION_LIMIT;
};

// Only approved Late Check-In requests (or explicit Late Check-In manual punches) show 'late'; otherwise normal 'present'
const isApprovedLateRequest = (r) =>
  r?.approvalStatus === 'approved' &&
  (r?.exceptionType === 'Late Check-In' || r?.clockIn?.punchType === 'Late Check-In');

const normalizeRecordStatus = (r) => {
  if (!r) return r;
  const obj = typeof r.toObject === 'function' ? r.toObject() : { ...r };
  if (obj.status === 'late' && !isApprovedLateRequest(obj) && obj.clockIn?.punchType !== 'Late Check-In') {
    obj.status = 'present';
  }
  return obj;
};

// Haversine distance in meters between two lat/lng coordinates
const getDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

const evaluateGeofence = async (coordinates, location) => {
  if (location !== 'Office' || !coordinates?.lat || !coordinates?.lng) {
    return { geofenceStatus: 'not_applicable', distanceMeters: null };
  }
  const settings = await StudioSettings.findOne({ key: 'default' });
  if (!settings || !settings.geofenceEnabled || settings.officeLat == null || settings.officeLng == null) {
    return { geofenceStatus: 'not_applicable', distanceMeters: null };
  }
  const distanceMeters = getDistanceMeters(
    Number(coordinates.lat),
    Number(coordinates.lng),
    Number(settings.officeLat),
    Number(settings.officeLng)
  );
  const radius = Number(settings.officeRadiusMeters) || 200;
  return {
    geofenceStatus: distanceMeters <= radius ? 'verified' : 'out_of_range',
    distanceMeters,
  };
};

// Helper: Count how many times user used Late/Forgot punch allowance in current calendar month
const getMonthlyExceptionsUsed = async (userId, targetDate = new Date()) => {
  const yearMonth = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE })
    .format(targetDate)
    .slice(0, 7); // "YYYY-MM"

  const count = await Attendance.countDocuments({
    user: userId,
    date: { $regex: `^${yearMonth}` },
    $or: [
      { exceptionType: { $in: ['Late Check-In', 'Forgot Check-In', 'Forgot Check-Out'] } },
      { 'clockIn.punchType': { $in: ['Late Check-In', 'Forgot Check-In'] } },
      { 'clockOut.punchType': { $in: ['Forgot Check-Out'] } },
    ],
  });

  return count;
};

// @desc Clock In with photo capture & 3/month Late/Forgot punch allowance
// @route POST /api/attendance/clock-in
exports.clockIn = async (req, res) => {
  try {
    const userId = req.user._id;
    const { photo, note, location, punchType, coordinates } = req.body;

    const { totalMinutes } = getLocalTimeParts();
    const { graceCutoffMinutes, cutoffLabel } = getShiftGraceRules(req.user);
    const isPastCutoff = totalMinutes > graceCutoffMinutes;

    const exceptionLimit = getUserExceptionLimit(req.user);
    const usedExceptions = await getMonthlyExceptionsUsed(userId);
    const remainingExceptions = Math.max(0, exceptionLimit - usedExceptions);

    let effectivePunchType = punchType || 'Regular';
    let exceptionType = 'none';

    // If past 15-minute grace after employee's shiftStartTime, check-in requires a monthly Late or Forgot Check-In allowance
    if (isPastCutoff) {
      if (remainingExceptions <= 0) {
        const formattedCurrentTime = new Intl.DateTimeFormat('en-IN', {
          timeZone: TIMEZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date());

        return res.status(403).json({
          success: false,
          message: `Monthly allowance exhausted: You have used all ${exceptionLimit} Late / Forgot Check-in allowances for this month. Check-in after ${cutoffLabel} is closed (Current: ${formattedCurrentTime}). Allowance refreshes on the 1st of next month. Please contact Admin.`,
        });
      }

      effectivePunchType = punchType === 'Forgot Check-In' ? 'Forgot Check-In' : 'Late Check-In';
      exceptionType = effectivePunchType;
    } else if (punchType === 'Late Check-In' || punchType === 'Forgot Check-In') {
      // Explicitly filed as exception
      if (remainingExceptions <= 0) {
        return res.status(403).json({
          success: false,
          message: `Monthly allowance exhausted: You have used all ${exceptionLimit} Late / Forgot Check-in allowances for this month. Allowance refreshes next month.`,
        });
      }
      effectivePunchType = punchType;
      exceptionType = punchType;
    }

    if (!photo) {
      return res.status(400).json({ success: false, message: 'Photo verification is required to Clock In' });
    }

    const today = getTodayDateString();
    let record = await Attendance.findOne({ user: userId, date: today });

    if (record && record.clockIn && record.clockIn.timestamp) {
      return res.status(400).json({
        success: false,
        message: 'You have already clocked in today',
        data: record,
      });
    }

    if (record && record.approvalStatus === 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Your punch request is already pending Admin approval.',
      });
    }

    // Save photo to Cloudinary (with local disk fallback)
    const photoPath = await saveBase64Image(photo, `clockin-${req.user.employeeId || req.user._id}`);
    const now = new Date();

    // Check if this requires Admin Approval (Late Check-In or Forgot Check-In)
    if (exceptionType !== 'none') {
      const requestData = {
        requestType: effectivePunchType,
        requestedAt: now,
        photo: photoPath,
        note: note || '',
        location: location || 'Office',
        status: 'pending',
      };

      if (!record) {
        record = new Attendance({
          user: userId,
          date: today,
          status: 'late',
          exceptionType,
          approvalStatus: 'pending',
          pendingRequest: requestData,
        });
      } else {
        record.approvalStatus = 'pending';
        record.exceptionType = exceptionType;
        record.status = 'late';
        record.pendingRequest = requestData;
      }

      await record.save();

      getAdminEmails(User)
        .then((adminEmails) =>
          notifyExceptionRequested({
            employee: req.user,
            requestType: effectivePunchType,
            record,
            adminEmails,
          })
        )
        .catch((e) => console.warn('[Email Notice]:', e.message));

      const newRemaining = remainingExceptions - 1;
      return res.status(200).json({
        success: true,
        message: `${effectivePunchType} request sent to Admin for approval. You will be automatically clocked in once approved. (${newRemaining} of ${exceptionLimit} monthly allowances remaining)`,
        data: record,
        isPendingApproval: true,
        exceptionQuota: {
          limit: exceptionLimit,
          used: exceptionLimit - newRemaining,
          remaining: newRemaining,
        },
      });
    }

    // Regular on-time Clock In (within 15-minute grace after shiftStartTime) -> Automatically checked in!
    let status = 'present';
    if (totalMinutes > graceCutoffMinutes) {
      status = 'late';
    }

    const geoIn = await evaluateGeofence(coordinates, location || 'Office');
    const clockInData = {
      timestamp: now,
      photo: photoPath,
      note: note || '',
      location: location || 'Office',
      ...(coordinates?.lat && coordinates?.lng ? { coordinates } : {}),
      ...geoIn,
      punchType: 'Regular',
    };

    if (!record) {
      record = new Attendance({
        user: userId,
        date: today,
        clockIn: clockInData,
        status,
        approvalStatus: 'none',
        exceptionType: 'none',
      });
    } else {
      record.clockIn = clockInData;
      record.status = status;
      record.approvalStatus = 'none';
      record.exceptionType = 'none';
    }

    await record.save();

    notifyAttendancePunch({ employee: req.user, type: 'Clock In', record }).catch((e) =>
      console.warn('[Email Notice]:', e.message)
    );

    res.status(200).json({
      success: true,
      message: `Clocked in successfully at ${now.toLocaleTimeString('en-IN', { timeZone: TIMEZONE })}`,
      data: record,
      exceptionQuota: {
        limit: exceptionLimit,
        used: usedExceptions,
        remaining: remainingExceptions,
      },
    });
  } catch (error) {
    console.error('Clock-in error:', error);
    res.status(500).json({ success: false, message: 'Server error during clock in', error: error.message });
  }
};

// @desc Clock Out with photo capture & Forgot Check-out allowance
// @route POST /api/attendance/clock-out
exports.clockOut = async (req, res) => {
  try {
    const userId = req.user._id;
    const { photo, note, location, punchType, coordinates } = req.body;

    const { totalMinutes } = getLocalTimeParts();
    const { checkOutCutoffMinutes, checkOutCutoffLabel } = getShiftGraceRules(req.user);
    const isPastCutoff = totalMinutes > checkOutCutoffMinutes;

    const exceptionLimit = getUserExceptionLimit(req.user);
    const usedExceptions = await getMonthlyExceptionsUsed(userId);
    const remainingExceptions = Math.max(0, exceptionLimit - usedExceptions);

    let effectivePunchType = punchType || 'Regular';
    let isException = false;

    // Enforce Rule: Check-out after cutoff requires Forgot Check-Out exception allowance
    if (isPastCutoff) {
      if (remainingExceptions <= 0) {
        const formattedCurrentTime = new Intl.DateTimeFormat('en-IN', {
          timeZone: TIMEZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date());

        return res.status(403).json({
          success: false,
          message: `Monthly allowance exhausted: You have used all ${exceptionLimit} Late / Forgot punch allowances for this month. Check-out after ${checkOutCutoffLabel} is closed (Current: ${formattedCurrentTime}). Allowance refreshes on the 1st of next month. Please contact Admin or HR.`,
        });
      }
      effectivePunchType = 'Forgot Check-Out';
      isException = true;
    } else if (punchType === 'Forgot Check-Out') {
      if (remainingExceptions <= 0) {
        return res.status(403).json({
          success: false,
          message: `Monthly allowance exhausted: You have used all ${exceptionLimit} Late / Forgot punch allowances for this month. Allowance refreshes next month.`,
        });
      }
      effectivePunchType = 'Forgot Check-Out';
      isException = true;
    }

    if (!photo) {
      return res.status(400).json({ success: false, message: 'Photo verification is required to Clock Out' });
    }

    const today = getTodayDateString();
    const record = await Attendance.findOne({ user: userId, date: today });

    if (!record || !record.clockIn || !record.clockIn.timestamp) {
      return res.status(400).json({ success: false, message: 'You have not clocked in yet today' });
    }

    if (record.clockOut && record.clockOut.timestamp) {
      return res.status(400).json({ success: false, message: 'You have already clocked out today' });
    }

    if (record.approvalStatus === 'pending') {
      return res.status(400).json({ success: false, message: 'You already have a punch request pending Admin approval.' });
    }

    const photoPath = await saveBase64Image(photo, `clockout-${req.user.employeeId || req.user._id}`);
    const now = new Date();

    // If Forgot Check-Out (past 07:00 PM) -> Send to Admin for Approval!
    if (isException) {
      record.approvalStatus = 'pending';
      record.pendingRequest = {
        requestType: 'Forgot Check-Out',
        requestedAt: now,
        photo: photoPath,
        note: note || '',
        location: location || 'Office',
        status: 'pending',
      };

      await record.save();

      getAdminEmails(User)
        .then((adminEmails) =>
          notifyExceptionRequested({
            employee: req.user,
            requestType: effectivePunchType,
            record,
            adminEmails,
          })
        )
        .catch((e) => console.warn('[Email Notice]:', e.message));

      const newRemaining = remainingExceptions - 1;
      return res.status(200).json({
        success: true,
        message: `Forgot Check-Out request sent to Admin for approval. You will be automatically clocked out once approved. (${newRemaining} of ${exceptionLimit} monthly allowances remaining)`,
        data: record,
        isPendingApproval: true,
        exceptionQuota: {
          limit: exceptionLimit,
          used: exceptionLimit - newRemaining,
          remaining: newRemaining,
        },
      });
    }

    // Regular on-time Clock Out (before 07:00 PM) -> Automatically checked out!
    const clockInTime = new Date(record.clockIn.timestamp);
    const diffMs = now - clockInTime;
    const totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

    const geoOut = await evaluateGeofence(coordinates, location || 'Office');
    record.clockOut = {
      timestamp: now,
      photo: photoPath,
      note: note || '',
      location: location || 'Office',
      ...(coordinates?.lat && coordinates?.lng ? { coordinates } : {}),
      ...geoOut,
      punchType: 'Regular',
    };
    record.totalHours = totalHours;

    if (totalHours < 4.5 && record.status === 'present') {
      record.status = 'half-day';
    }

    await record.save();

    notifyAttendancePunch({ employee: req.user, type: 'Clock Out', record }).catch((e) =>
      console.warn('[Email Notice]:', e.message)
    );

    res.status(200).json({
      success: true,
      message: `Clocked out successfully at ${now.toLocaleTimeString('en-IN', { timeZone: TIMEZONE })}. Total hours: ${totalHours} hrs`,
      data: record,
      exceptionQuota: {
        limit: exceptionLimit,
        used: usedExceptions,
        remaining: remainingExceptions,
      },
    });
  } catch (error) {
    console.error('Clock-out error:', error);
    res.status(500).json({ success: false, message: 'Server error during clock out', error: error.message });
  }
};

// @desc Get Today's attendance status & exception quota balance
// @route GET /api/attendance/today
exports.getTodayStatus = async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const today = getTodayDateString();
    const record = await Attendance.findOne({ user: req.user._id, date: today }).sort({ updatedAt: -1 });
    const { totalMinutes } = getLocalTimeParts();

    const exceptionLimit = getUserExceptionLimit(req.user);
    const usedExceptions = await getMonthlyExceptionsUsed(req.user._id);
    const remainingExceptions = Math.max(0, exceptionLimit - usedExceptions);

    const { graceCutoffMinutes, cutoffLabel, checkOutCutoffMinutes, checkOutCutoffLabel } = getShiftGraceRules(req.user);
    const isPastCheckInCutoff = totalMinutes > graceCutoffMinutes;
    const isPastCheckOutCutoff = totalMinutes > checkOutCutoffMinutes;

    const isCheckInLocked = isPastCheckInCutoff && remainingExceptions <= 0;
    const isCheckOutLocked = isPastCheckOutCutoff && remainingExceptions <= 0;

    const now = new Date();
    const monthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

    res.json({
      success: true,
      data: record || null,
      serverTime: new Date(),
      rules: {
        checkInCutoff: cutoffLabel,
        checkOutCutoff: checkOutCutoffLabel,
        isPastCheckInCutoff,
        isPastCheckOutCutoff,
        isCheckInLocked,
        isCheckOutLocked,
      },
      exceptionQuota: {
        limit: exceptionLimit,
        used: usedExceptions,
        remaining: remainingExceptions,
        month: monthName,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Get user's own attendance history
// @route GET /api/attendance/my-history
exports.getMyHistory = async (req, res) => {
  try {
    const { month, year } = req.query; // YYYY-MM or optional month/year
    const query = { user: req.user._id };

    if (month && year) {
      const monthPadded = String(month).padStart(2, '0');
      query.date = { $regex: `^${year}-${monthPadded}` };
    }

    const records = (await Attendance.find(query).sort({ date: -1 })).map(normalizeRecordStatus);

    // Calculate quick stats
    const totalPresent = records.filter((r) => r.status === 'present').length;
    const totalLate = records.filter((r) => r.status === 'late').length;
    const totalHalfDay = records.filter((r) => r.status === 'half-day').length;
    const totalHours = records.reduce((acc, curr) => acc + (curr.totalHours || 0), 0);
    const totalExceptions = records.filter(
      (r) =>
        r.exceptionType === 'Late Check-In' ||
        r.exceptionType === 'Forgot Check-In' ||
        r.exceptionType === 'Forgot Check-Out' ||
        r.clockIn?.punchType === 'Late Check-In' ||
        r.clockIn?.punchType === 'Forgot Check-In' ||
        r.clockOut?.punchType === 'Forgot Check-Out'
    ).length;

    res.json({
      success: true,
      data: records,
      stats: {
        totalDays: records.length,
        totalPresent,
        totalLate,
        totalHalfDay,
        totalExceptions,
        totalHours: Math.round(totalHours * 10) / 10,
      },
      exceptionQuota: {
        limit: getUserExceptionLimit(req.user),
        used: totalExceptions,
        remaining: Math.max(0, getUserExceptionLimit(req.user) - totalExceptions),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get all attendance records with filtering
// @route GET /api/attendance/all
exports.getAllAttendance = async (req, res) => {
  try {
    const { date, month, startDate, endDate, department, employeeId, status } = req.query;
    const filter = {};

    if (date) {
      filter.date = date;
    } else if (startDate && endDate) {
      filter.date = { $gte: startDate, $lte: endDate };
    } else if (month) {
      filter.date = { $regex: `^${month}` }; // e.g. "2026-11"
    }

    if (status) {
      filter.status = status;
    }

    // Populate user
    let records = (
      await Attendance.find(filter)
        .populate('user', 'name employeeId email department designation profileImage shiftStartTime')
        .sort({ date: -1, 'clockIn.timestamp': -1 })
    ).map(normalizeRecordStatus);

    // Filter by department or employeeId if provided
    if (department && department !== 'All') {
      records = records.filter((r) => r.user && r.user.department === department);
    }
    if (employeeId) {
      records = records.filter((r) => r.user && r.user.employeeId.toLowerCase().includes(employeeId.toLowerCase()));
    }

    const total = records.length;
    const pageNum = parseInt(req.query.page, 10);
    const limitNum = parseInt(req.query.limit, 10);
    if (Number.isFinite(pageNum) && Number.isFinite(limitNum) && pageNum > 0 && limitNum > 0) {
      const startIdx = (pageNum - 1) * limitNum;
      const paginated = records.slice(startIdx, startIdx + limitNum);
      return res.json({
        success: true,
        count: total,
        data: paginated,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.max(1, Math.ceil(total / limitNum)),
        },
      });
    }

    res.json({ success: true, count: total, data: records });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get live today feed (all employee check-ins for today with photos)
// @route GET /api/attendance/today-feed
exports.getTodayFeed = async (req, res) => {
  try {
    const today = getTodayDateString();
    const records = await Attendance.find({ date: today })
      .populate('user', 'name employeeId department designation profileImage')
      .sort({ 'clockIn.timestamp': -1 });

    res.json({ success: true, data: records, date: today });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Update attendance record manually
// @route PUT /api/attendance/:id
exports.updateAttendance = async (req, res) => {
  try {
    const { status, adminRemark, totalHours, approvalStatus } = req.body;
    const record = await Attendance.findById(req.params.id);

    if (!record) {
      return res.status(404).json({ success: false, message: 'Attendance record not found' });
    }

    if (status) record.status = status;
    if (approvalStatus) record.approvalStatus = approvalStatus;
    if (adminRemark !== undefined) record.adminRemark = adminRemark;
    if (totalHours !== undefined) record.totalHours = totalHours;

    await record.save();
    res.json({ success: true, message: 'Attendance updated successfully', data: record });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Manually mark or override employee attendance (Check-in / Check-out)
// @route POST /api/attendance/manual-checkin
exports.manualCheckIn = async (req, res) => {
  try {
    const {
      userId,
      date, // YYYY-MM-DD or DD/MM/YYYY
      checkInTime, // e.g. "09:30" (24h format HH:MM)
      checkOutTime, // e.g. "18:30" (optional)
      status, // 'present' | 'late' | 'half-day' | 'absent'
      location = 'Office',
      note = '',
      adminRemark = '',
    } = req.body;

    if (!userId && !req.body.employeeId) {
      return res.status(400).json({ success: false, message: 'Please select an employee' });
    }

    // Resilient employee resolution by Mongo ObjectId, employeeId, or name
    let employee = null;
    const lookupId = userId || req.body.employeeId;
    if (mongoose.isValidObjectId(lookupId)) {
      employee = await User.findById(lookupId);
    }
    if (!employee && req.body.employeeId) {
      employee = await User.findOne({ employeeId: String(req.body.employeeId).trim() });
    }
    if (!employee && lookupId) {
      employee = await User.findOne({ employeeId: String(lookupId).trim() });
    }
    if (!employee && lookupId) {
      employee = await User.findOne({ name: String(lookupId).trim() });
    }

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: `Employee "${lookupId}" not found in system. Please select a valid employee.`,
      });
    }

    // Safely normalize date to YYYY-MM-DD
    const targetDate = normalizeDateString(date);
    const shiftStart = employee.shiftStartTime || '09:30';
    const effectiveCheckInTime = checkInTime || shiftStart;

    // Helper to construct a local Date object in Asia/Kolkata (+05:30)
    const parseDateTime = (dateStr, timeStr) => {
      if (!timeStr) return null;
      const [hStr, mStr] = String(timeStr).split(':');
      const hh = String(hStr || '0').padStart(2, '0');
      const mm = String(mStr || '0').padStart(2, '0');
      const d = new Date(`${dateStr}T${hh}:${mm}:00+05:30`);
      return isNaN(d.getTime()) ? new Date() : d;
    };

    const checkInDate = parseDateTime(targetDate, effectiveCheckInTime);
    const checkOutDate = checkOutTime ? parseDateTime(targetDate, checkOutTime) : null;

    if (checkOutDate && checkOutDate < checkInDate) {
      return res.status(400).json({
        success: false,
        message: 'Check-out time cannot be earlier than Check-in time',
      });
    }

    // Auto-determine status if not explicitly provided
    let calculatedStatus = status;
    if (!calculatedStatus) {
      const [inH, inM] = effectiveCheckInTime.split(':').map(Number);
      const [shiftH, shiftM] = shiftStart.split(':').map(Number);
      const inMinutes = inH * 60 + inM;
      const cutoffMinutes = shiftH * 60 + shiftM + 15; // 15-min grace
      calculatedStatus = inMinutes > cutoffMinutes ? 'late' : 'present';
    }

    let totalHours = 0;
    if (checkInDate && checkOutDate) {
      const diffMs = checkOutDate.getTime() - checkInDate.getTime();
      totalHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
    }

    let record = await Attendance.findOne({ user: employee._id, date: targetDate });

    const remarkText =
      adminRemark ||
      note ||
      `Manual attendance recorded by Admin (${req.user?.name || 'Administrator'})`;

    if (!record) {
      record = new Attendance({
        user: employee._id,
        date: targetDate,
        status: calculatedStatus,
        approvalStatus: 'approved',
        exceptionType: 'none',
        adminRemark: remarkText,
        clockIn: {
          timestamp: checkInDate,
          location: location || 'Office',
          note: note || 'Manual Check-in by Admin',
          punchType: calculatedStatus === 'late' ? 'Late Check-In' : 'Regular',
        },
        totalHours: totalHours,
      });

      if (checkOutDate) {
        record.clockOut = {
          timestamp: checkOutDate,
          location: location || 'Office',
          note: note || 'Manual Check-out by Admin',
          punchType: 'Regular',
        };
      }
    } else {
      record.status = calculatedStatus;
      record.approvalStatus = 'approved';
      record.adminRemark = remarkText;

      record.clockIn = {
        ...(record.clockIn || {}),
        timestamp: checkInDate,
        location: location || record.clockIn?.location || 'Office',
        note: note || record.clockIn?.note || 'Manual Check-in by Admin',
        punchType: calculatedStatus === 'late' ? 'Late Check-In' : 'Regular',
      };

      if (checkOutDate) {
        record.clockOut = {
          ...(record.clockOut || {}),
          timestamp: checkOutDate,
          location: location || record.clockOut?.location || 'Office',
          note: note || record.clockOut?.note || 'Manual Check-out by Admin',
          punchType: 'Regular',
        };
        record.totalHours = totalHours;
      } else if (record.clockOut?.timestamp) {
        const diffMs = new Date(record.clockOut.timestamp).getTime() - checkInDate.getTime();
        record.totalHours = Math.max(0, parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2)));
      }
    }

    await record.save();
    try {
      await record.populate('user', 'name employeeId department designation profileImage email personalEmail');
    } catch (popErr) {
      console.warn('Populate notice:', popErr.message);
    }

    notifyManualAttendance({
      employee,
      record,
      adminName: req.user?.name || 'Admin',
    }).catch((e) => console.warn('[Email Notice]:', e.message));

    logAudit({
      actor: req.user,
      action: 'Manual Check-In Recorded',
      entityType: 'Attendance',
      entityId: record._id,
      details: `${employee.name} (${employee.employeeId}) on ${targetDate} — ${calculatedStatus}`,
    });

    return res.status(200).json({
      success: true,
      message: `Successfully recorded manual attendance for ${employee.name} (${targetDate})`,
      data: record,
    });
  } catch (error) {
    console.error('[Manual Check-In Error]:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error recording manual attendance',
    });
  }
};

// @desc Admin: Get all pending regularization requests (Late Check-in, Forgot Check-in/out)
// @route GET /api/attendance/regularize/pending
exports.getPendingRegularizeRequests = async (req, res) => {
  try {
    const requests = await Attendance.find({ approvalStatus: 'pending' })
      .populate('user', 'name employeeId department designation profileImage email')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Review regularization request (Approve / Reject)
// @route PUT /api/attendance/regularize/:id/review
exports.reviewRegularizeRequest = async (req, res) => {
  try {
    const { status, adminRemarks } = req.body; // 'approved' | 'rejected'

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be 'approved' or 'rejected'" });
    }

    const record = await Attendance.findById(req.params.id).populate('user', 'name employeeId email personalEmail');
    if (!record) {
      return res.status(404).json({ success: false, message: 'Attendance record not found' });
    }

    if (record.approvalStatus !== 'pending' || !record.pendingRequest) {
      return res.status(400).json({ success: false, message: 'No pending regularization request found for this record' });
    }

    const reqData = record.pendingRequest;
    record.approvalStatus = status;
    record.pendingRequest.status = status;
    record.pendingRequest.adminRemarks = adminRemarks || '';
    record.pendingRequest.reviewedBy = req.user._id;
    record.pendingRequest.reviewedAt = new Date();
    record.adminRemark = adminRemarks || `${status === 'approved' ? 'Approved' : 'Rejected'} by Admin (${req.user.name})`;

    if (status === 'approved') {
      // AUTOMATIC CHECK-IN OR CHECK-OUT
      if (reqData.requestType === 'Late Check-In' || reqData.requestType === 'Forgot Check-In') {
        record.clockIn = {
          timestamp: reqData.requestedAt || new Date(),
          photo: reqData.photo,
          note: reqData.note || '',
          location: reqData.location || 'Office',
          punchType: reqData.requestType,
        };
        // Only approved Late Check-In shows 'late'; Forgot Check-In shows normal 'present'
        record.status = reqData.requestType === 'Late Check-In' ? 'late' : 'present';
        record.exceptionType = reqData.requestType;
      } else if (reqData.requestType === 'Forgot Check-Out') {
        const outTime = reqData.requestedAt || new Date();
        const inTime = record.clockIn?.timestamp ? new Date(record.clockIn.timestamp) : outTime;
        const diffMs = Math.max(0, outTime - inTime);
        const totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

        record.clockOut = {
          timestamp: outTime,
          photo: reqData.photo,
          note: reqData.note || '',
          location: reqData.location || 'Office',
          punchType: 'Forgot Check-Out',
        };
        record.totalHours = totalHours;
        record.exceptionType = 'Forgot Check-Out';

        if (totalHours < 4.5 && record.status === 'present') {
          record.status = 'half-day';
        }
      }
    } else {
      // If rejected, reset exceptionType so employee's monthly allowance isn't wasted
      record.exceptionType = 'none';
      if (record.status === 'late') {
        record.status = 'absent';
      }
    }

    await record.save();

    if (record.user) {
      notifyExceptionReviewed({
        employee: record.user,
        requestType: reqData.requestType,
        status,
        adminRemarks: record.adminRemark,
        date: record.date,
      }).catch((e) => console.warn('[Email Notice]:', e.message));
    }

    res.json({
      success: true,
      message: `Request ${status} successfully. ${status === 'approved' ? 'Automatic punch completed.' : ''}`,
      data: record,
    });
  } catch (error) {
    console.error('Review regularize error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get individual employee attendance report with breakdown & stats
// @route GET /api/attendance/report/employee/:userId
exports.getEmployeeAttendanceReport = async (req, res) => {
  try {
    const { userId } = req.params;
    const { startDate, endDate, month } = req.query;

    const employee = await User.findById(userId).select('-password');
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const query = { user: userId };
    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    } else if (month) {
      query.date = { $regex: `^${month}` };
    }

    const records = await Attendance.find(query).sort({ date: 1 });

    // Fetch approved leaves during this period
    let leaves = [];
    try {
      const Leave = require('../models/Leave');
      const leaveQuery = { user: userId, status: 'approved' };
      if (startDate && endDate) {
        leaveQuery.$or = [
          {
            startDate: { $lte: new Date(`${endDate}T23:59:59.999Z`) },
            endDate: { $gte: new Date(`${startDate}T00:00:00.000Z`) },
          },
        ];
      } else if (month) {
        const [yearStr, monthStr] = month.split('-');
        const y = parseInt(yearStr, 10);
        const m = parseInt(monthStr, 10) - 1;
        const startOfMonth = new Date(y, m, 1);
        const endOfMonth = new Date(y, m + 1, 0, 23, 59, 59, 999);
        leaveQuery.$or = [
          { startDate: { $lte: endOfMonth }, endDate: { $gte: startOfMonth } },
        ];
      }
      leaves = await Leave.find(leaveQuery).sort({ startDate: 1 });
    } catch (e) {
      console.warn('Leaves fetch warning:', e.message);
    }

    // Aggregated statistics
    const totalDays = records.length;
    const totalPresent = records.filter((r) => r.status === 'present').length;
    const totalLate = records.filter((r) => r.status === 'late').length;
    const totalHalfDay = records.filter((r) => r.status === 'half-day').length;
    const totalAbsent = records.filter((r) => r.status === 'absent').length;
    const totalHours = records.reduce((acc, curr) => acc + (curr.totalHours || 0), 0);
    const avgDailyHours = totalDays > 0 ? Math.round((totalHours / totalDays) * 100) / 100 : 0;
    const totalExceptions = records.filter(
      (r) =>
        r.exceptionType === 'Late Check-In' ||
        r.exceptionType === 'Forgot Check-In' ||
        r.exceptionType === 'Forgot Check-Out' ||
        r.clockIn?.punchType === 'Late Check-In' ||
        r.clockIn?.punchType === 'Forgot Check-In' ||
        r.clockOut?.punchType === 'Forgot Check-Out'
    ).length;

    res.json({
      success: true,
      data: {
        employee,
        records,
        leaves,
        summary: {
          totalDays,
          totalPresent,
          totalLate,
          totalHalfDay,
          totalAbsent,
          totalLeaves: leaves.length,
          totalHours: Math.round(totalHours * 100) / 100,
          avgDailyHours,
          totalExceptions,
        },
      },
    });
  } catch (error) {
    console.error('getEmployeeAttendanceReport error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Bulk approve/reject pending regularization requests
// @route POST /api/attendance/regularize/bulk-review
exports.bulkReviewRegularizeRequests = async (req, res) => {
  try {
    const { ids, status, adminRemarks } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No request IDs provided' });
    }
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be approved or rejected' });
    }

    const records = await Attendance.find({ _id: { $in: ids }, approvalStatus: 'pending' }).populate(
      'user',
      'name employeeId email personalEmail'
    );

    let updatedCount = 0;
    for (const record of records) {
      const reqData = record.pendingRequest;
      if (!reqData) continue;

      record.approvalStatus = status;
      record.pendingRequest.status = status;
      record.pendingRequest.adminRemarks = adminRemarks || '';
      record.pendingRequest.reviewedBy = req.user._id;
      record.pendingRequest.reviewedAt = new Date();
      record.adminRemark = adminRemarks || `Bulk ${status} by Admin (${req.user.name})`;

      if (status === 'approved') {
        if (reqData.requestType === 'Late Check-In' || reqData.requestType === 'Forgot Check-In') {
          record.clockIn = {
            timestamp: reqData.requestedAt || new Date(),
            photo: reqData.photo,
            note: reqData.note || '',
            location: reqData.location || 'Office',
            punchType: reqData.requestType,
          };
          record.status = reqData.requestType === 'Late Check-In' ? 'late' : 'present';
          record.exceptionType = reqData.requestType;
        } else if (reqData.requestType === 'Forgot Check-Out') {
          const outTime = reqData.requestedAt || new Date();
          const inTime = record.clockIn?.timestamp ? new Date(record.clockIn.timestamp) : outTime;
          const totalHours = Math.round((Math.max(0, outTime - inTime) / (1000 * 60 * 60)) * 100) / 100;
          record.clockOut = {
            timestamp: outTime,
            photo: reqData.photo,
            note: reqData.note || '',
            location: reqData.location || 'Office',
            punchType: 'Forgot Check-Out',
          };
          record.totalHours = totalHours;
          record.exceptionType = 'Forgot Check-Out';
          if (totalHours < 4.5 && record.status === 'present') {
            record.status = 'half-day';
          }
        }
      } else {
        record.exceptionType = 'none';
        if (record.status === 'late') record.status = 'absent';
      }

      await record.save();
      updatedCount += 1;

      if (record.user) {
        notifyExceptionReviewed({
          employee: record.user,
          requestType: reqData.requestType,
          status,
          adminRemarks: record.adminRemark,
          date: record.date,
        }).catch((e) => console.warn('[Email Notice]:', e.message));
      }
    }

    logAudit({
      actor: req.user,
      action: `Bulk Regularize ${status}`,
      entityType: 'Attendance',
      details: `${updatedCount} request(s) ${status}`,
    });

    res.json({
      success: true,
      message: `${updatedCount} request(s) ${status} successfully`,
      updatedCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


