const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Holiday = require('../models/Holiday');
const StudioSettings = require('../models/StudioSettings');
const {
  getAdminEmails,
  notifyMissedClockOut,
  notifyDailyAdminDigest,
  isResendConfigured,
} = require('./emailService');

const TIMEZONE = 'Asia/Kolkata';

const getTodayDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(date);

const getLocalMinutes = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10) % 24;
  const minute = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
  return hour * 60 + minute;
};

// In-memory daily deduplication guards
const sentClockOutReminders = new Set(); // `${date}:${userId}`
let lastDigestDate = '';

const sendDailyDigest = async () => {
  const today = getTodayDateString();
  const todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);

  const [totalEmployees, todayRecords, approvedLeavesToday, pendingLeaves, pendingRegularizations, adminEmails] =
    await Promise.all([
      User.countDocuments({ role: 'employee', status: 'active' }),
      Attendance.find({ date: today }),
      Leave.countDocuments({
        status: 'approved',
        startDate: { $lte: todayDate },
        endDate: { $gte: todayDate },
      }),
      Leave.countDocuments({ status: 'pending' }),
      Attendance.countDocuments({ approvalStatus: 'pending' }),
      getAdminEmails(User),
    ]);

  if (!adminEmails || adminEmails.length === 0) return { skipped: true, reason: 'No admin emails' };

  const presentCount = todayRecords.filter((r) => r.status === 'present').length;
  const lateCount = todayRecords.filter((r) => r.status === 'late').length;
  const absentCount = Math.max(0, totalEmployees - todayRecords.length - approvedLeavesToday);

  await notifyDailyAdminDigest({
    adminEmails,
    date: today,
    summary: {
      totalEmployees,
      presentCount,
      lateCount,
      onLeaveCount: approvedLeavesToday,
      absentCount,
      pendingLeaves,
      pendingRegularizations,
    },
  });

  lastDigestDate = today;
  return { sent: true, date: today };
};

const runScheduledChecks = async () => {
  try {
    if (!isResendConfigured()) return;

    const settings = await StudioSettings.findOne({ key: 'default' });
    const remindersEnabled = settings ? settings.remindersEnabled !== false : true;
    const dailyDigestEnabled = settings ? settings.dailyDigestEnabled !== false : true;

    const today = getTodayDateString();
    const nowMinutes = getLocalMinutes();

    // 1. Missed Clock-Out Reminder (30 mins past user's shiftEndTime)
    if (remindersEnabled) {
      const openRecords = await Attendance.find({
        date: today,
        'clockIn.timestamp': { $exists: true },
        'clockOut.timestamp': { $exists: false },
      }).populate('user', 'name email personalEmail shiftEndTime employeeId');

      for (const rec of openRecords) {
        const emp = rec.user;
        if (!emp) continue;
        const key = `${today}:${emp._id}`;
        if (sentClockOutReminders.has(key)) continue;

        const [endH, endM] = String(emp.shiftEndTime || '18:30').split(':').map(Number);
        const shiftEndMins = (Number.isFinite(endH) ? endH : 18) * 60 + (Number.isFinite(endM) ? endM : 30);

        if (nowMinutes >= shiftEndMins + 30 && nowMinutes <= shiftEndMins + 180) {
          sentClockOutReminders.add(key);
          notifyMissedClockOut({ employee: emp, date: today }).catch((e) =>
            console.warn('[Scheduler Reminder]:', e.message)
          );
        }
      }
    }

    // 2. Daily Admin Digest after 08:30 PM IST (20:30 = 1230 mins)
    if (dailyDigestEnabled && nowMinutes >= 20 * 60 + 30 && lastDigestDate !== today) {
      const isHoliday = await Holiday.findOne({ date: today });
      const isSunday =
        new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, weekday: 'short' }).format(new Date()) === 'Sun';
      if (!isHoliday && !isSunday) {
        await sendDailyDigest();
      } else {
        lastDigestDate = today;
      }
    }
  } catch (err) {
    console.warn('[Scheduler Notice]:', err.message);
  }
};

let schedulerInterval = null;
const startScheduler = () => {
  if (schedulerInterval) return;
  // Run every 15 minutes
  schedulerInterval = setInterval(runScheduledChecks, 15 * 60 * 1000);
};

module.exports = { startScheduler, sendDailyDigest };
