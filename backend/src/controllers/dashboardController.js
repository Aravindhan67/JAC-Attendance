const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Holiday = require('../models/Holiday');
const AuditLog = require('../models/AuditLog');
const Task = require('../models/Task');
const StudioSettings = require('../models/StudioSettings');
const { logAudit } = require('../utils/auditLogger');
const { sendDailyDigest } = require('../utils/scheduler');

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

      const monthlySalary = Number(emp.monthlySalary) || 0;
      const perDayRate = monthlySalary > 0 && daysInMonth > 0 ? Math.round((monthlySalary / daysInMonth) * 100) / 100 : 0;
      const estimatedGross = monthlySalary > 0 ? Math.min(monthlySalary, Math.round(payableDays * perDayRate)) : 0;
      const deductions = monthlySalary > 0 ? Math.max(0, monthlySalary - estimatedGross) : 0;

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
        monthlySalary,
        perDayRate,
        deductions,
        netPayable: estimatedGross,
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

// @desc Admin: Comprehensive analytics across Attendance, Tasks, Leaves & Staff
// @route GET /api/dashboard/analytics
exports.getFullAnalytics = async (req, res) => {
  try {
    const today = getTodayDateString();
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);

    const last14Dates = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      last14Dates.push({
        date: getTodayDateString(d),
        label: new Intl.DateTimeFormat('en-US', {
          timeZone: TIMEZONE,
          month: 'short',
          day: 'numeric',
        }).format(d),
      });
    }

    const [
      allUsers,
      recentAttendance,
      todayAttendance,
      allTasks,
      allLeaves,
      todayHoliday,
    ] = await Promise.all([
      User.find().select('department role status shiftStartTime'),
      Attendance.find({ date: { $in: last14Dates.map((d) => d.date) } }).select(
        'date status workMode totalHours user'
      ),
      Attendance.find({ date: today }).populate('user', 'department'),
      Task.find().select('status priority dueDate subtasks'),
      Leave.find().select('status leaveType totalDays createdAt startDate endDate'),
      Holiday.findOne({ date: today }),
    ]);

    const activeEmployees = allUsers.filter((u) => u.role === 'employee' && u.status === 'active');
    const totalActiveEmp = activeEmployees.length;

    // 1. Attendance 14-day trend
    const trend14Days = last14Dates.map((d) => {
      const recs = recentAttendance.filter((r) => r.date === d.date);
      const present = recs.filter((r) => r.status === 'present').length;
      const late = recs.filter((r) => r.status === 'late').length;
      const total = recs.length;
      const rate = totalActiveEmp > 0 ? Math.min(100, Math.round((total / totalActiveEmp) * 100)) : 0;
      const sumHours = recs.reduce((acc, r) => acc + (r.totalHours || 0), 0);
      const avgHours = total > 0 ? Number((sumHours / total).toFixed(1)) : 0;
      return { ...d, present, late, total, rate, avgHours };
    });

    const isSunday =
      new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, weekday: 'short' }).format(new Date()) === 'Sun';
    const approvedLeavesToday = allLeaves.filter((l) => {
      if (l.status !== 'approved') return false;
      const s = new Date(l.startDate);
      s.setHours(0, 0, 0, 0);
      return s <= todayDate && new Date(l.endDate || l.startDate) >= todayDate;
    }).length;

    const todayStatus = {
      present: todayAttendance.filter((r) => r.status === 'present').length,
      late: todayAttendance.filter((r) => r.status === 'late').length,
      halfDay: todayAttendance.filter((r) => r.status === 'half-day').length,
      onLeave: approvedLeavesToday,
      absent:
        todayHoliday || isSunday
          ? 0
          : Math.max(0, totalActiveEmp - todayAttendance.length - approvedLeavesToday),
    };

    const workModeToday = {
      office: todayAttendance.filter((r) => (r.workMode || 'office') === 'office').length,
      wfh: todayAttendance.filter((r) => r.workMode === 'wfh').length,
    };

    // Department attendance breakdown
    const deptMap = {};
    activeEmployees.forEach((emp) => {
      const dept = emp.department || 'General';
      if (!deptMap[dept]) deptMap[dept] = { department: dept, totalStaff: 0, presentToday: 0 };
      deptMap[dept].totalStaff += 1;
    });
    todayAttendance.forEach((rec) => {
      const dept = rec.user?.department || 'General';
      if (!deptMap[dept]) deptMap[dept] = { department: dept, totalStaff: 0, presentToday: 0 };
      deptMap[dept].presentToday += 1;
    });
    const departmentAttendance = Object.values(deptMap).map((d) => ({
      ...d,
      rate: d.totalStaff > 0 ? Math.min(100, Math.round((d.presentToday / d.totalStaff) * 100)) : 0,
    }));

    // 2. Tasks Analytics
    const now = new Date();
    const tasksByStatus = {
      todo: allTasks.filter((t) => t.status === 'todo').length,
      in_progress: allTasks.filter((t) => t.status === 'in_progress').length,
      review: allTasks.filter((t) => t.status === 'review').length,
      done: allTasks.filter((t) => t.status === 'done').length,
    };
    const tasksByPriority = {
      low: allTasks.filter((t) => t.priority === 'low').length,
      medium: allTasks.filter((t) => t.priority === 'medium').length,
      high: allTasks.filter((t) => t.priority === 'high').length,
      urgent: allTasks.filter((t) => t.priority === 'urgent').length,
    };
    const overdueTasks = allTasks.filter(
      (t) => t.status !== 'done' && t.dueDate && new Date(t.dueDate) < now
    ).length;
    let subtaskTotal = 0;
    let subtaskCompleted = 0;
    allTasks.forEach((t) => {
      const subs = t.subtasks || [];
      subtaskTotal += subs.length;
      subtaskCompleted += subs.filter((s) => s.completed).length;
    });

    // 3. Leaves Analytics
    const leavesByStatus = {
      pending: allLeaves.filter((l) => l.status === 'pending').length,
      approved: allLeaves.filter((l) => l.status === 'approved').length,
      rejected: allLeaves.filter((l) => l.status === 'rejected').length,
    };
    const leaveTypeMap = {};
    allLeaves.forEach((l) => {
      const type = l.leaveType || 'Other';
      if (!leaveTypeMap[type]) leaveTypeMap[type] = { type, count: 0, days: 0 };
      leaveTypeMap[type].count += 1;
      leaveTypeMap[type].days += l.totalDays || 1;
    });

    const monthlyLeaveTrend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const count = allLeaves.filter((l) => {
        const ld = new Date(l.startDate || l.createdAt);
        const lym = `${ld.getFullYear()}-${String(ld.getMonth() + 1).padStart(2, '0')}`;
        return lym === ym;
      }).length;
      monthlyLeaveTrend.push({ month: ym, label, count });
    }

    // 4. Staff Analytics
    const staffDeptMap = {};
    allUsers.forEach((u) => {
      const dept = u.department || 'General';
      staffDeptMap[dept] = (staffDeptMap[dept] || 0) + 1;
    });
    const staffByDepartment = Object.entries(staffDeptMap)
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => b.count - a.count);

    res.json({
      success: true,
      data: {
        attendance: {
          trend14Days,
          todayStatus,
          workModeToday,
          departmentAttendance,
        },
        tasks: {
          totalTasks: allTasks.length,
          byStatus: tasksByStatus,
          byPriority: tasksByPriority,
          overdueTasks,
          completionRate:
            allTasks.length > 0 ? Math.round((tasksByStatus.done / allTasks.length) * 100) : 0,
          subtaskTotal,
          subtaskCompleted,
        },
        leaves: {
          totalLeaves: allLeaves.length,
          byStatus: leavesByStatus,
          byType: Object.values(leaveTypeMap).sort((a, b) => b.count - a.count),
          monthlyTrend: monthlyLeaveTrend,
        },
        staff: {
          totalUsers: allUsers.length,
          byDepartment: staffByDepartment,
          byStatus: {
            active: allUsers.filter((u) => u.status === 'active').length,
            inactive: allUsers.filter((u) => u.status !== 'active').length,
          },
          byRole: {
            admin: allUsers.filter((u) => u.role === 'admin').length,
            employee: allUsers.filter((u) => u.role === 'employee').length,
          },
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Employee: Get own monthly payslip & attendance breakdown
// @route GET /api/dashboard/my-payslip?month=YYYY-MM
exports.getMyPayslip = async (req, res) => {
  try {
    const defaultMonth = getTodayDateString().slice(0, 7);
    const monthParam = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : defaultMonth;
    const [yearNum, monthNum] = monthParam.split('-').map(Number);

    const startOfMonth = new Date(yearNum, monthNum - 1, 1, 0, 0, 0, 0);
    const endOfMonth = new Date(yearNum, monthNum, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

    const emp = await User.findById(req.user._id).select('-password');
    const [empRecs, empLeaves, holidays] = await Promise.all([
      Attendance.find({ user: req.user._id, date: { $regex: `^${monthParam}` } }),
      Leave.find({
        user: req.user._id,
        status: 'approved',
        startDate: { $lte: endOfMonth },
        endDate: { $gte: startOfMonth },
      }),
      Holiday.find({ date: { $regex: `^${monthParam}` } }),
    ]);

    const holidaysCount = holidays.length;
    const presentDays = empRecs.filter((r) => r.status === 'present').length;
    const lateDays = empRecs.filter((r) => r.status === 'late').length;
    const halfDays = empRecs.filter((r) => r.status === 'half-day').length;
    const totalHours = Math.round(empRecs.reduce((s, r) => s + (r.totalHours || 0), 0) * 100) / 100;
    const overtimeHours =
      Math.round(empRecs.reduce((s, r) => s + Math.max(0, (r.totalHours || 0) - 9), 0) * 100) / 100;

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
      if (lv.leaveType === 'Unpaid Leave') unpaidLeaveDays += dCount;
      else paidLeaveDays += dCount;
    }

    const payableDays =
      Math.round((presentDays + lateDays + halfDays * 0.5 + paidLeaveDays + holidaysCount) * 10) / 10;
    const monthlySalary = Number(emp.monthlySalary) || 0;
    const perDayRate = monthlySalary > 0 && daysInMonth > 0 ? Math.round((monthlySalary / daysInMonth) * 100) / 100 : 0;
    const netPayable = monthlySalary > 0 ? Math.min(monthlySalary, Math.round(payableDays * perDayRate)) : 0;
    const deductions = monthlySalary > 0 ? Math.max(0, monthlySalary - netPayable) : 0;

    res.json({
      success: true,
      month: monthParam,
      daysInMonth,
      data: {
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
        monthlySalary,
        perDayRate,
        deductions,
        netPayable,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get Studio Settings (Geo-fence + Notifications)
// @route GET /api/dashboard/settings
exports.getStudioSettings = async (req, res) => {
  try {
    let settings = await StudioSettings.findOne({ key: 'default' });
    if (!settings) {
      settings = await StudioSettings.create({ key: 'default' });
    }
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Update Studio Settings (Geo-fence + Notifications)
// @route PUT /api/dashboard/settings
exports.updateStudioSettings = async (req, res) => {
  try {
    const {
      officeName,
      officeAddress,
      officeLat,
      officeLng,
      officeRadiusMeters,
      geofenceEnabled,
      remindersEnabled,
      dailyDigestEnabled,
    } = req.body;

    let settings = await StudioSettings.findOne({ key: 'default' });
    if (!settings) settings = new StudioSettings({ key: 'default' });

    if (officeName !== undefined) settings.officeName = officeName;
    if (officeAddress !== undefined) settings.officeAddress = officeAddress;
    if (officeLat !== undefined) settings.officeLat = officeLat === '' || officeLat === null ? null : Number(officeLat);
    if (officeLng !== undefined) settings.officeLng = officeLng === '' || officeLng === null ? null : Number(officeLng);
    if (officeRadiusMeters !== undefined) settings.officeRadiusMeters = Number(officeRadiusMeters) || 200;
    if (geofenceEnabled !== undefined) settings.geofenceEnabled = Boolean(geofenceEnabled);
    if (remindersEnabled !== undefined) settings.remindersEnabled = Boolean(remindersEnabled);
    if (dailyDigestEnabled !== undefined) settings.dailyDigestEnabled = Boolean(dailyDigestEnabled);

    await settings.save();

    logAudit({
      actor: req.user,
      action: 'Updated Studio Settings',
      entityType: 'System',
      entityId: settings._id,
      details: `Geofence: ${settings.geofenceEnabled ? `${settings.officeRadiusMeters}m` : 'Off'}`,
    });

    res.json({ success: true, message: 'Studio settings saved', data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Manually trigger Daily Admin Digest Email
// @route POST /api/dashboard/send-digest
exports.triggerDailyDigest = async (req, res) => {
  try {
    const result = await sendDailyDigest();
    res.json({
      success: true,
      message: result.sent ? 'Daily attendance digest sent to Admin emails!' : result.reason || 'Digest skipped',
      data: result,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
