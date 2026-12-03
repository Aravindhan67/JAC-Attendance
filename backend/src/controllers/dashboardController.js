const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Holiday = require('../models/Holiday');
const AuditLog = require('../models/AuditLog');

const TIMEZONE = 'Asia/Kolkata';

const getTodayDateString = (date = new Date()) => {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(date);
};

// @desc Get Admin Dashboard Statistics + 7-Day Trend + Holiday Awareness
// @route GET /api/dashboard/admin
exports.getAdminDashboardStats = async (req, res) => {
  try {
    const today = getTodayDateString();
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);

    const isSunday = new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, weekday: 'short' }).format(new Date()) === 'Sun';
    const todayHoliday = await Holiday.findOne({ date: today });

    // 1. Total Active Employees
    const totalEmployees = await User.countDocuments({ role: 'employee', status: 'active' });

    // 2. Today's Attendance
    const todayRecords = await Attendance.find({ date: today }).populate(
      'user',
      'name employeeId department designation profileImage shiftStartTime'
    );

    const presentCount = todayRecords.filter((r) => r.status === 'present').length;
    const lateCount = todayRecords.filter((r) => r.status === 'late').length;
    const halfDayCount = todayRecords.filter((r) => r.status === 'half-day').length;
    const totalClockedIn = todayRecords.length;

    // 3. Approved Leaves for Today
    const approvedLeavesToday = await Leave.countDocuments({
      status: 'approved',
      startDate: { $lte: todayDate },
      endDate: { $gte: todayDate },
    });

    // 4. Pending Leave Requests & Pending Regularization Requests
    const [pendingLeaves, pendingRegularizations] = await Promise.all([
      Leave.countDocuments({ status: 'pending' }),
      Attendance.countDocuments({ approvalStatus: 'pending' }),
    ]);

    // 5. Estimated Absent count (0 on Holidays or Sundays)
    const isNonWorkingDay = Boolean(todayHoliday) || isSunday;
    const absentCount = isNonWorkingDay
      ? 0
      : Math.max(0, totalEmployees - totalClockedIn - approvedLeavesToday);

    // 6. Recent 8 check-ins
    const recentCheckIns = todayRecords.slice(0, 8);

    // 7. 7-Day Attendance Trend
    const last7Dates = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      last7Dates.push({
        date: getTodayDateString(d),
        label: new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, weekday: 'short' }).format(d),
      });
    }

    const trendRecords = await Attendance.find({
      date: { $in: last7Dates.map((d) => d.date) },
    }).select('date status');

    const weeklyTrend = last7Dates.map((d) => {
      const dayRecs = trendRecords.filter((r) => r.date === d.date);
      const present = dayRecs.filter((r) => r.status === 'present').length;
      const late = dayRecs.filter((r) => r.status === 'late').length;
      const total = dayRecs.length;
      const rate = totalEmployees > 0 ? Math.min(100, Math.round((total / totalEmployees) * 100)) : 0;
      return { ...d, present, late, total, rate };
    });

    res.json({
      success: true,
      data: {
        totalEmployees,
        presentCount,
        lateCount,
        halfDayCount,
        onLeaveCount: approvedLeavesToday,
        absentCount,
        pendingLeaves,
        pendingRegularizations,
        totalClockedIn,
        attendanceRate: totalEmployees > 0 ? Math.round((totalClockedIn / totalEmployees) * 100) : 0,
        recentCheckIns,
        weeklyTrend,
        todayHoliday,
        isSunday,
        today,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Monthly Payroll Readiness Summary across all staff
// @route GET /api/dashboard/payroll?month=YYYY-MM
exports.getPayrollSummary = async (req, res) => {
  try {
    const defaultMonth = getTodayDateString().slice(0, 7);
    const monthParam = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : defaultMonth;
    const [yearNum, monthNum] = monthParam.split('-').map(Number);

    const startOfMonth = new Date(yearNum, monthNum - 1, 1, 0, 0, 0, 0);
    const endOfMonth = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

    const [employees, records, leaves, holidays] = await Promise.all([
      User.find({ status: 'active' }).select('-password').sort({ employeeId: 1 }),
      Attendance.find({ date: { $regex: `^${monthParam}` } }),
      Leave.find({
        status: 'approved',
        startDate: { $lte: endOfMonth },
        endDate: { $gte: startOfMonth },
      }),
      Holiday.find({ date: { $regex: `^${monthParam}` } }),
    ]);

    const holidaysCount = holidays.length;

    const rows = employees.map((emp) => {
      const empIdStr = String(emp._id);
      const empRecs = records.filter((r) => String(r.user) === empIdStr);
      const empLeaves = leaves.filter((l) => String(l.user) === empIdStr);

      const presentDays = empRecs.filter((r) => r.status === 'present').length;
      const lateDays = empRecs.filter((r) => r.status === 'late').length;
      const halfDays = empRecs.filter((r) => r.status === 'half-day').length;
      const totalHours = Math.round(empRecs.reduce((s, r) => s + (r.totalHours || 0), 0) * 100) / 100;
      const overtimeHours =
        Math.round(
          empRecs.reduce((s, r) => s + Math.max(0, (r.totalHours || 0) - 9), 0) * 100
        ) / 100;

      let paidLeaveDays = 0;
      let unpaidLeaveDays = 0;
      for (const lv of empLeaves) {
        const cur = new Date(Math.max(new Date(lv.startDate).getTime(), startOfMonth.getTime()));
        const last = new Date(Math.min(new Date(lv.endDate).getTime(), endOfMonth.getTime()));
        cur.setHours(0, 0, 0, 0);
        last.setHours(0, 0, 0, 0);
        let dCount = 0;
        while (cur <= last) {
          dCount++;
          cur.setDate(cur.getDate() + 1);
        }
        if (lv.leaveType === 'Unpaid Leave') {
          unpaidLeaveDays += dCount;
        } else {
          paidLeaveDays += dCount;
        }
      }

      const payableDays =
        Math.round((presentDays + lateDays + halfDays * 0.5 + paidLeaveDays + holidaysCount) * 10) / 10;

      return {
        userId: emp._id,
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department,
        designation: emp.designation,
        presentDays,
        lateDays,
        halfDays,
        paidLeaveDays,
        unpaidLeaveDays,
        holidaysCount,
        totalHours,
        overtimeHours,
        payableDays,
      };
    });

    res.json({
      success: true,
      month: monthParam,
      daysInMonth,
      holidaysCount,
      data: rows,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get recent system audit logs
// @route GET /api/dashboard/audit-logs
exports.getAuditLogs = async (req, res) => {
  try {
    const limit = Math.min(100, parseInt(req.query.limit || '30', 10));
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(limit);
    res.json({ success: true, count: logs.length, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
