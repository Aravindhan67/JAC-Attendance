import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api, { getPhotoUrl } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import PhotoModal from '../components/PhotoModal';
import PayslipModal from '../components/PayslipModal';
import { NavLink } from 'react-router-dom';
import {
  SpotlightCard,
  BlurText,
  CountUpNumber,
  MotionList,
  MotionItem,
} from '../components/MotionPrimitives';
import {
  Users,
  CheckCircle2,
  Clock,
  CalendarOff,
  UserX,
  Camera,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Calendar,
  FileSpreadsheet,
  History,
  Trash2,
  Plus,
  Download,
  BarChart3,
  MapPin,
  Megaphone,
  Settings,
  Send,
  Receipt,
} from 'lucide-react';
import {
  DonutChartCard,
  BarChartCard,
  HorizontalBarCard,
  AreaTrendChartCard,
  CHART_COLORS,
} from '../components/AnalyticsCharts';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'payroll' | 'holidays' | 'audit'

  // Payroll state
  const [payrollMonth, setPayrollMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payrollData, setPayrollData] = useState([]);
  const [loadingPayroll, setLoadingPayroll] = useState(false);

  // Holidays state
  const [holidays, setHolidays] = useState([]);
  const [newHoliday, setNewHoliday] = useState({ date: '', name: '', type: 'Public Holiday' });
  const [savingHoliday, setSavingHoliday] = useState(false);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Full Analytics state
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  // Payslip modal
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  // Studio Settings & Notices state
  const [studioSettings, setStudioSettings] = useState({
    officeName: 'JAC MediaLand Hub',
    officeAddress: '',
    officeLat: '',
    officeLng: '',
    officeRadiusMeters: 200,
    geofenceEnabled: false,
    remindersEnabled: true,
    dailyDigestEnabled: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [announcements, setAnnouncements] = useState([]);
  const [newAnnouncement, setNewAnnouncement] = useState({ title: '', message: '', priority: 'normal' });
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  const formatTimeSafe = (timestamp) => {
    if (!timestamp) return '—';
    try {
      const d = new Date(timestamp);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '—';
    }
  };

  const fetchDashboard = async () => {
    try {
      const res = await api.get('/dashboard/admin');
      if (res.data.success) {
        setStats(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    // Auto-refresh feed every 30 seconds for live admin view
    const interval = setInterval(fetchDashboard, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchPayroll = async (month = payrollMonth) => {
    setLoadingPayroll(true);
    try {
      const res = await api.get(`/dashboard/payroll?month=${month}`);
      if (res.data.success) setPayrollData(res.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPayroll(false);
    }
  };

  const fetchHolidays = async () => {
    try {
      const res = await api.get('/holidays');
      if (res.data.success) setHolidays(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const res = await api.get('/dashboard/audit-logs?limit=40');
      if (res.data.success) setAuditLogs(res.data.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAudit(false);
    }
  };

  const fetchAnalytics = async () => {
    setLoadingAnalytics(true);
    setAnalyticsError('');
    try {
      const res = await api.get('/dashboard/analytics');
      if (res.data.success) {
        setAnalyticsData(res.data.data);
        return;
      }
    } catch (err) {
      console.warn('Primary /dashboard/analytics failed, building from existing endpoints:', err?.message);
    }

    // Fallback: aggregate from existing live endpoints so graphs always render
    try {
      const todayStr = stats?.today || new Date().toISOString().slice(0, 10);
      const last14Dates = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const dateStr = d.toISOString().slice(0, 10);
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        last14Dates.push({ date: dateStr, label });
      }
      const start14Str = last14Dates[0].date;

      const [empRes, taskRes, leaveRes, att14Res] = await Promise.all([
        api.get('/employees').catch(() => ({ data: { data: [] } })),
        api.get('/tasks').catch(() => ({ data: { data: [] } })),
        api.get('/leaves/all?status=all').catch(() => ({ data: { data: [] } })),
        api.get(`/attendance/all?startDate=${start14Str}&endDate=${todayStr}`).catch(() => ({ data: { data: [] } })),
      ]);

      const users = empRes.data?.data || [];
      const tasks = taskRes.data?.data || [];
      const leaves = leaveRes.data?.data || [];
      const all14Att = att14Res.data?.data || [];
      const todayAtt = all14Att.filter((r) => r.date === todayStr);

      const activeEmp = users.filter((u) => u.role === 'employee' && u.status === 'active');
      const totalActiveEmp = activeEmp.length;

      const trend14Days = last14Dates.map((d) => {
        const recs = all14Att.filter((r) => r.date === d.date);
        const present = recs.filter((r) => r.status === 'present').length;
        const late = recs.filter((r) => r.status === 'late').length;
        const total = recs.length;
        const rate = totalActiveEmp > 0 ? Math.min(100, Math.round((total / totalActiveEmp) * 100)) : 0;
        return { ...d, present, late, total, rate };
      });
      const deptMap = {};
      activeEmp.forEach((u) => {
        const d = u.department || 'General';
        if (!deptMap[d]) deptMap[d] = { department: d, totalStaff: 0, presentToday: 0 };
        deptMap[d].totalStaff += 1;
      });
      todayAtt.forEach((r) => {
        const d = r.user?.department || 'General';
        if (!deptMap[d]) deptMap[d] = { department: d, totalStaff: 0, presentToday: 0 };
        deptMap[d].presentToday += 1;
      });

      const now = new Date();
      const tasksByStatus = {
        todo: tasks.filter((t) => t.status === 'todo').length,
        in_progress: tasks.filter((t) => t.status === 'in_progress').length,
        review: tasks.filter((t) => t.status === 'review').length,
        done: tasks.filter((t) => t.status === 'done').length,
      };
      let subtaskTotal = 0;
      let subtaskCompleted = 0;
      tasks.forEach((t) => {
        const subs = t.subtasks || [];
        subtaskTotal += subs.length;
        subtaskCompleted += subs.filter((s) => s.completed).length;
      });

      const leaveTypeMap = {};
      leaves.forEach((l) => {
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
        const count = leaves.filter((l) => {
          const ld = new Date(l.startDate || l.createdAt);
          return `${ld.getFullYear()}-${String(ld.getMonth() + 1).padStart(2, '0')}` === ym;
        }).length;
        monthlyLeaveTrend.push({ month: ym, label, count });
      }

      const staffDeptMap = {};
      users.forEach((u) => {
        const d = u.department || 'General';
        staffDeptMap[d] = (staffDeptMap[d] || 0) + 1;
      });

      setAnalyticsData({
        attendance: {
          trend14Days,
          todayStatus: {
            present: stats?.presentCount ?? todayAtt.filter((r) => r.status === 'present').length,
            late: stats?.lateCount ?? todayAtt.filter((r) => r.status === 'late').length,
            halfDay: stats?.halfDayCount ?? todayAtt.filter((r) => r.status === 'half-day').length,
            onLeave: stats?.onLeaveCount ?? 0,
            absent: stats?.absentCount ?? 0,
          },
          workModeToday: {
            office: todayAtt.filter((r) => (r.workMode || 'office') === 'office').length,
            wfh: todayAtt.filter((r) => r.workMode === 'wfh').length,
          },
          departmentAttendance: Object.values(deptMap).map((d) => ({
            ...d,
            rate: d.totalStaff > 0 ? Math.min(100, Math.round((d.presentToday / d.totalStaff) * 100)) : 0,
          })),
        },
        tasks: {
          totalTasks: tasks.length,
          byStatus: tasksByStatus,
          byPriority: {
            low: tasks.filter((t) => t.priority === 'low').length,
            medium: tasks.filter((t) => t.priority === 'medium').length,
            high: tasks.filter((t) => t.priority === 'high').length,
            urgent: tasks.filter((t) => t.priority === 'urgent').length,
          },
          overdueTasks: tasks.filter((t) => t.status !== 'done' && t.dueDate && new Date(t.dueDate) < now).length,
          completionRate: tasks.length > 0 ? Math.round((tasksByStatus.done / tasks.length) * 100) : 0,
          subtaskTotal,
          subtaskCompleted,
        },
        leaves: {
          totalLeaves: leaves.length,
          byStatus: {
            pending: leaves.filter((l) => l.status === 'pending').length,
            approved: leaves.filter((l) => l.status === 'approved').length,
            rejected: leaves.filter((l) => l.status === 'rejected').length,
          },
          byType: Object.values(leaveTypeMap).sort((a, b) => b.count - a.count),
          monthlyTrend: monthlyLeaveTrend,
        },
        staff: {
          totalUsers: users.length,
          byDepartment: Object.entries(staffDeptMap)
            .map(([department, count]) => ({ department, count }))
            .sort((a, b) => b.count - a.count),
          byStatus: {
            active: users.filter((u) => u.status === 'active').length,
            inactive: users.filter((u) => u.status !== 'active').length,
          },
          byRole: {
            admin: users.filter((u) => u.role === 'admin').length,
            employee: users.filter((u) => u.role === 'employee').length,
          },
        },
      });
    } catch (fallbackErr) {
      setAnalyticsError(fallbackErr.message || 'Unable to load analytics');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const fetchStudioAndNotices = async () => {
    try {
      const [setRes, annRes] = await Promise.all([
        api.get('/dashboard/settings'),
        api.get('/announcements'),
      ]);
      if (setRes.data.success && setRes.data.data) {
        const d = setRes.data.data;
        setStudioSettings({
          officeName: d.officeName || 'JAC MediaLand Hub',
          officeAddress: d.officeAddress || '',
          officeLat: d.officeLat ?? '',
          officeLng: d.officeLng ?? '',
          officeRadiusMeters: d.officeRadiusMeters ?? 200,
          geofenceEnabled: Boolean(d.geofenceEnabled),
          remindersEnabled: d.remindersEnabled !== false,
          dailyDigestEnabled: d.dailyDigestEnabled !== false,
        });
      }
      if (annRes.data.success) setAnnouncements(annRes.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeTab === 'payroll') fetchPayroll(payrollMonth);
    if (activeTab === 'holidays') fetchHolidays();
    if (activeTab === 'audit') fetchAuditLogs();
    if (activeTab === 'analytics') fetchAnalytics();
    if (activeTab === 'settings') fetchStudioAndNotices();
  }, [activeTab, payrollMonth]);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setSettingsMsg('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStudioSettings((prev) => ({
          ...prev,
          officeLat: Number(pos.coords.latitude.toFixed(6)),
          officeLng: Number(pos.coords.longitude.toFixed(6)),
        }));
        setSettingsMsg('Captured your current GPS coordinates.');
      },
      () => setSettingsMsg('Unable to access GPS location. Please allow location permission.'),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      const res = await api.put('/dashboard/settings', studioSettings);
      if (res.data.success) setSettingsMsg('Studio settings saved successfully.');
    } catch (err) {
      setSettingsMsg(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendDigestNow = async () => {
    setSendingDigest(true);
    setSettingsMsg('');
    try {
      const res = await api.post('/dashboard/send-digest');
      setSettingsMsg(res.data.message || 'Daily digest triggered.');
    } catch (err) {
      setSettingsMsg(err.response?.data?.message || 'Failed to send digest.');
    } finally {
      setSendingDigest(false);
    }
  };

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault();
    if (!newAnnouncement.title || !newAnnouncement.message) return;
    setSavingAnnouncement(true);
    try {
      const res = await api.post('/announcements', newAnnouncement);
      if (res.data.success) {
        setNewAnnouncement({ title: '', message: '', priority: 'normal' });
        fetchStudioAndNotices();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    try {
      await api.delete(`/announcements/${id}`);
      fetchStudioAndNotices();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    if (!newHoliday.date || !newHoliday.name.trim()) return;
    setSavingHoliday(true);
    try {
      const res = await api.post('/holidays', newHoliday);
      if (res.data.success) {
        setNewHoliday({ date: '', name: '', type: 'Public Holiday' });
        fetchHolidays();
        fetchDashboard();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add holiday');
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (id) => {
    try {
      await api.delete(`/holidays/${id}`);
      fetchHolidays();
      fetchDashboard();
    } catch (err) {
      alert('Failed to delete holiday');
    }
  };

  const exportPayrollCSV = () => {
    if (!payrollData.length) return;
    const headers = ['Employee ID', 'Name', 'Department', 'Present', 'Late', 'Half-Day', 'Paid Leave', 'Unpaid Leave', 'Holidays', 'Total Hours', 'Overtime Hours', 'Payable Days'];
    const rows = payrollData.map((r) => [
      r.employeeId,
      `"${r.name}"`,
      `"${r.department}"`,
      r.presentDays,
      r.lateDays,
      r.halfDays,
      r.paidLeaveDays,
      r.unpaidLeaveDays,
      r.holidaysCount,
      r.totalHours,
      r.overtimeHours,
      r.payableDays,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JAC_Payroll_${payrollMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Admin Workspace Tabs */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-zinc-200 shadow-warm-sm w-full sm:w-fit">
        {[
          { id: 'overview', label: 'Live Overview', icon: TrendingUp },
          { id: 'analytics', label: 'Analysis Graphs', icon: BarChart3 },
          { id: 'payroll', label: 'Monthly Payroll', icon: FileSpreadsheet },
          { id: 'holidays', label: 'Holidays', icon: Calendar },
          { id: 'settings', label: 'Studio & Notices', icon: Settings },
          { id: 'audit', label: 'Audit Log', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 sm:flex-initial px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                active ? 'bg-zinc-950 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-zinc-950">Portal-Wide Analysis Graphs</h2>
              <p className="text-xs text-zinc-500">
                Visual breakdown across Attendance, Tasks, Leaves, and Staff Directory
              </p>
            </div>
            <button
              type="button"
              onClick={fetchAnalytics}
              disabled={loadingAnalytics}
              className="px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold self-start sm:self-auto disabled:opacity-50"
            >
              {loadingAnalytics ? 'Refreshing...' : 'Refresh Analytics'}
            </button>
          </div>

          {loadingAnalytics && !analyticsData ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-56 bg-white border border-zinc-200 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : analyticsData ? (
            <>
              {/* 1. Attendance Analytics */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500 px-1">
                  1. Attendance & Punctuality Analytics
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <AreaTrendChartCard
                    title="14-Day Attendance Rate"
                    subtitle="Percentage of active staff clocking in daily"
                    unit="%"
                    maxValue={100}
                    data={(analyticsData.attendance?.trend14Days || []).map((d) => ({
                      label: d.label,
                      value: d.rate,
                    }))}
                  />
                  <BarChartCard
                    title="14-Day Present vs Late Check-Ins"
                    subtitle="Daily breakdown of on-time and late arrivals"
                    primaryLabel="On Time"
                    primaryColor={CHART_COLORS.ink}
                    secondaryLabel="Late"
                    secondaryColor={CHART_COLORS.amber}
                    data={(analyticsData.attendance?.trend14Days || []).map((d) => ({
                      label: d.label.split(' ')[1] || d.label,
                      value: d.present,
                      secondaryValue: d.late,
                      hint: `${d.rate}%`,
                    }))}
                  />
                  <DonutChartCard
                    title="Today's Attendance Mix"
                    subtitle="Live workforce status distribution"
                    centerLabel="Clocked/Leave"
                    data={[
                      { label: 'Present', value: analyticsData.attendance?.todayStatus?.present || 0, color: CHART_COLORS.emerald },
                      { label: 'Late', value: analyticsData.attendance?.todayStatus?.late || 0, color: CHART_COLORS.amber },
                      { label: 'Half-Day', value: analyticsData.attendance?.todayStatus?.halfDay || 0, color: CHART_COLORS.sky },
                      { label: 'On Leave', value: analyticsData.attendance?.todayStatus?.onLeave || 0, color: CHART_COLORS.violet },
                      { label: 'Absent', value: analyticsData.attendance?.todayStatus?.absent || 0, color: CHART_COLORS.rose },
                    ]}
                  />
                  <HorizontalBarCard
                    title="Department Attendance Today"
                    subtitle="Attendance percentage by department"
                    unit="%"
                    data={(analyticsData.attendance?.departmentAttendance || []).map((d) => ({
                      label: d.department,
                      value: d.rate,
                      sublabel: `(${d.presentToday}/${d.totalStaff})`,
                      color: CHART_COLORS.ink,
                    }))}
                  />
                </div>
              </div>

              {/* 2. Task Manager Analytics */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500 px-1">
                  2. Task Manager Analytics
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <DonutChartCard
                    title="Task Pipeline Status"
                    subtitle={`${analyticsData.tasks?.completionRate || 0}% completion · ${analyticsData.tasks?.overdueTasks || 0} overdue`}
                    centerLabel="Tasks"
                    data={[
                      { label: 'To Do', value: analyticsData.tasks?.byStatus?.todo || 0, color: CHART_COLORS.zinc500 },
                      { label: 'In Progress', value: analyticsData.tasks?.byStatus?.in_progress || 0, color: CHART_COLORS.sky },
                      { label: 'In Review', value: analyticsData.tasks?.byStatus?.review || 0, color: CHART_COLORS.amber },
                      { label: 'Done', value: analyticsData.tasks?.byStatus?.done || 0, color: CHART_COLORS.emerald },
                    ]}
                  />
                  <HorizontalBarCard
                    title="Tasks by Priority & Sub-tasks"
                    subtitle={`Sub-tasks completed: ${analyticsData.tasks?.subtaskCompleted || 0}/${analyticsData.tasks?.subtaskTotal || 0}`}
                    data={[
                      { label: 'Urgent', value: analyticsData.tasks?.byPriority?.urgent || 0, color: CHART_COLORS.rose },
                      { label: 'High', value: analyticsData.tasks?.byPriority?.high || 0, color: CHART_COLORS.amber },
                      { label: 'Medium', value: analyticsData.tasks?.byPriority?.medium || 0, color: CHART_COLORS.ink },
                      { label: 'Low', value: analyticsData.tasks?.byPriority?.low || 0, color: CHART_COLORS.zinc500 },
                    ]}
                  />
                </div>
              </div>

              {/* 3. Leave Approvals Analytics */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500 px-1">
                  3. Leave Approvals Analytics
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <DonutChartCard
                    title="Leave Request Status"
                    subtitle="All-time leave approval split"
                    centerLabel="Requests"
                    data={[
                      { label: 'Pending', value: analyticsData.leaves?.byStatus?.pending || 0, color: CHART_COLORS.amber },
                      { label: 'Approved', value: analyticsData.leaves?.byStatus?.approved || 0, color: CHART_COLORS.emerald },
                      { label: 'Rejected', value: analyticsData.leaves?.byStatus?.rejected || 0, color: CHART_COLORS.rose },
                    ]}
                  />
                  <HorizontalBarCard
                    title="Leaves by Category"
                    subtitle="Request counts & total days"
                    data={(analyticsData.leaves?.byType || []).map((t) => ({
                      label: t.type,
                      value: t.count,
                      sublabel: `(${t.days}d)`,
                      color: CHART_COLORS.ink,
                    }))}
                  />
                  <BarChartCard
                    title="6-Month Leave Trend"
                    subtitle="Monthly leave requests submitted"
                    primaryLabel="Requests"
                    primaryColor={CHART_COLORS.ink}
                    data={(analyticsData.leaves?.monthlyTrend || []).map((m) => ({
                      label: m.label,
                      value: m.count,
                    }))}
                  />
                </div>
              </div>

              {/* 4. Staff Directory Analytics */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500 px-1">
                  4. Staff Directory Analytics
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <HorizontalBarCard
                    title="Headcount by Department"
                    subtitle={`Total accounts: ${analyticsData.staff?.totalUsers || 0}`}
                    data={(analyticsData.staff?.byDepartment || []).map((d) => ({
                      label: d.department,
                      value: d.count,
                      color: CHART_COLORS.ink,
                    }))}
                  />
                  <DonutChartCard
                    title="Workforce Account Mix"
                    subtitle={`${analyticsData.staff?.byRole?.admin || 0} Admins · ${analyticsData.staff?.byRole?.employee || 0} Employees`}
                    centerLabel="Accounts"
                    data={[
                      { label: 'Active', value: analyticsData.staff?.byStatus?.active || 0, color: CHART_COLORS.emerald },
                      { label: 'Inactive', value: analyticsData.staff?.byStatus?.inactive || 0, color: CHART_COLORS.zinc300 },
                    ]}
                  />
                </div>
              </div>
            </>
          ) : analyticsError ? (
            <div className="bg-white border border-rose-200 rounded-2xl p-6 text-center text-xs font-semibold text-rose-600">
              {analyticsError}
            </div>
          ) : null}
        </div>
      )}

      {activeTab === 'payroll' && (
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-zinc-950">Monthly Payroll Readiness</h2>
              <p className="text-xs text-zinc-500">Payable days, leaves, holidays, and overtime hours across all active staff</p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="text-xs px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-bold text-zinc-950"
              />
              <button
                type="button"
                onClick={exportPayrollCSV}
                disabled={payrollData.length === 0}
                className="px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {loadingPayroll ? (
            <div className="py-12 text-center text-xs text-zinc-400">Calculating payroll summary...</div>
          ) : payrollData.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-400">No active employees found.</div>
          ) : (
            <div className="overflow-x-auto border border-zinc-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-600 uppercase text-[10px] font-bold border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3 text-center">Present</th>
                    <th className="py-3 px-3 text-center">Late</th>
                    <th className="py-3 px-3 text-center">Half-Day</th>
                    <th className="py-3 px-3 text-center">Paid Leave</th>
                    <th className="py-3 px-3 text-center">Unpaid</th>
                    <th className="py-3 px-3 text-center">Holidays</th>
                    <th className="py-3 px-3 text-center">Hours / OT</th>
                    <th className="py-3 px-3 text-right font-black text-zinc-950">Payable Days</th>
                    <th className="py-3 px-3 text-right font-black text-zinc-950">Net Payable</th>
                    <th className="py-3 px-4 text-right">Payslip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {payrollData.map((row) => (
                    <tr key={row.userId} className="hover:bg-zinc-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-zinc-950">{row.name}</div>
                        <div className="text-[10px] text-zinc-500 font-mono">{row.employeeId} • {row.department}</div>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700">{row.presentDays}</td>
                      <td className="py-3 px-3 text-center font-bold text-amber-700">{row.lateDays}</td>
                      <td className="py-3 px-3 text-center font-bold text-zinc-700">{row.halfDays}</td>
                      <td className="py-3 px-3 text-center font-semibold text-zinc-800">{row.paidLeaveDays}</td>
                      <td className="py-3 px-3 text-center font-semibold text-rose-600">{row.unpaidLeaveDays}</td>
                      <td className="py-3 px-3 text-center font-semibold text-zinc-600">{row.holidaysCount}</td>
                      <td className="py-3 px-3 text-center font-mono">
                        {row.totalHours}h {row.overtimeHours > 0 ? <span className="text-emerald-700 font-bold">(+{row.overtimeHours}h)</span> : ''}
                      </td>
                      <td className="py-3 px-3 text-right font-black text-zinc-950">{row.payableDays}</td>
                      <td className="py-3 px-3 text-right font-mono font-black text-zinc-950">
                        {row.monthlySalary > 0 ? `₹${Number(row.netPayable || 0).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPayslip(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-bold"
                        >
                          <Receipt className="w-3 h-3" />
                          Slip
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Geo-Fencing & Automated Reminders */}
          <form onSubmit={handleSaveSettings} className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-zinc-950 flex items-center gap-2">
                  <MapPin className="w-5 h-5" />
                  Studio Geo-Fencing &amp; Automation
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Verify Office punches within studio radius &amp; manage automated email reminders
                </p>
              </div>
              <button
                type="button"
                onClick={handleSendDigestNow}
                disabled={sendingDigest}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-bold text-zinc-900 flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3 h-3" />
                {sendingDigest ? 'Sending...' : 'Send Digest Now'}
              </button>
            </div>

            {settingsMsg && (
              <div className="p-3 rounded-xl bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-900">
                {settingsMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 mb-1">Studio Name</label>
                <input
                  type="text"
                  value={studioSettings.officeName}
                  onChange={(e) => setStudioSettings({ ...studioSettings, officeName: e.target.value })}
                  className="w-full text-xs px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-semibold text-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 mb-1">Allowed Radius (meters)</label>
                <input
                  type="number"
                  min="50"
                  max="5000"
                  value={studioSettings.officeRadiusMeters}
                  onChange={(e) => setStudioSettings({ ...studioSettings, officeRadiusMeters: e.target.value })}
                  className="w-full text-xs px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-mono font-bold text-zinc-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 mb-1">Office Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={studioSettings.officeLat}
                  onChange={(e) => setStudioSettings({ ...studioSettings, officeLat: e.target.value })}
                  placeholder="e.g. 13.082680"
                  className="w-full text-xs px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-mono text-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-600 mb-1">Office Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={studioSettings.officeLng}
                  onChange={(e) => setStudioSettings({ ...studioSettings, officeLng: e.target.value })}
                  placeholder="e.g. 80.270718"
                  className="w-full text-xs px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-mono text-zinc-950"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleUseCurrentGps}
              className="text-xs font-bold text-zinc-800 hover:text-zinc-950 underline underline-offset-2 flex items-center gap-1"
            >
              <MapPin className="w-3.5 h-3.5" />
              Use My Current GPS Location as Studio Center
            </button>

            <div className="space-y-2 pt-2 border-t border-zinc-100 text-xs font-semibold text-zinc-800">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={studioSettings.geofenceEnabled}
                  onChange={(e) => setStudioSettings({ ...studioSettings, geofenceEnabled: e.target.checked })}
                  className="rounded border-zinc-300"
                />
                <span>Enable Office Geo-Fencing Verification on Punches</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={studioSettings.remindersEnabled}
                  onChange={(e) => setStudioSettings({ ...studioSettings, remindersEnabled: e.target.checked })}
                  className="rounded border-zinc-300"
                />
                <span>Send Missed Clock-Out Email Reminders (30m after shift end)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={studioSettings.dailyDigestEnabled}
                  onChange={(e) => setStudioSettings({ ...studioSettings, dailyDigestEnabled: e.target.checked })}
                  className="rounded border-zinc-300"
                />
                <span>Send Daily 08:30 PM Admin Attendance Digest</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold disabled:opacity-50"
            >
              {savingSettings ? 'Saving Settings...' : 'Save Studio & Automation Settings'}
            </button>
          </form>

          {/* Studio Notice Board */}
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-black text-zinc-950 flex items-center gap-2">
                <Megaphone className="w-5 h-5" />
                Studio Notice Board
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Broadcast announcements &amp; alerts directly to every employee&apos;s home dashboard
              </p>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="space-y-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Notice title..."
                  value={newAnnouncement.title}
                  onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                  className="sm:col-span-2 text-xs px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-zinc-950"
                />
                <select
                  value={newAnnouncement.priority}
                  onChange={(e) => setNewAnnouncement({ ...newAnnouncement, priority: e.target.value })}
                  className="text-xs px-3 py-2 bg-white border border-zinc-200 rounded-xl font-bold text-zinc-950"
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                placeholder="Write announcement details..."
                value={newAnnouncement.message}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, message: e.target.value })}
                className="w-full text-xs px-3 py-2 bg-white border border-zinc-200 rounded-xl font-medium text-zinc-950 resize-none"
              />
              <button
                type="submit"
                disabled={savingAnnouncement}
                className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingAnnouncement ? 'Publishing...' : 'Publish Notice'}
              </button>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {announcements.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-6">No announcements published yet.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a._id} className="p-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-zinc-950">{a.title}</span>
                        {a.priority === 'important' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[9px] font-black uppercase">
                            Important
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-600 mt-1">{a.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(a._id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'holidays' && (
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-black text-zinc-950">Company Holiday Calendar</h2>
            <p className="text-xs text-zinc-500">Registered holidays are automatically excluded from Absent counts and included in Payroll</p>
          </div>

          <form onSubmit={handleAddHoliday} className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200">
            <input
              type="date"
              required
              value={newHoliday.date}
              onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
              className="text-xs px-3 py-2 bg-white border border-zinc-200 rounded-xl font-semibold text-zinc-950"
            />
            <input
              type="text"
              required
              placeholder="Holiday name (e.g. Pongal, Diwali)"
              value={newHoliday.name}
              onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
              className="text-xs px-3 py-2 bg-white border border-zinc-200 rounded-xl font-semibold text-zinc-950 sm:col-span-2"
            />
            <button
              type="submit"
              disabled={savingHoliday}
              className="bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {savingHoliday ? 'Adding...' : 'Add Holiday'}
            </button>
          </form>

          {holidays.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">No holidays added yet.</div>
          ) : (
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-2xl overflow-hidden">
              {holidays.map((h) => (
                <div key={h._id} className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-zinc-50">
                  <div>
                    <div className="text-xs font-black text-zinc-950">{h.name}</div>
                    <div className="text-[11px] font-mono text-zinc-500">{h.date} • {h.type}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h._id)}
                    className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                    title="Delete holiday"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-zinc-950">System Audit Log</h2>
              <p className="text-xs text-zinc-500">Recent administrative actions across staff, attendance, leaves, and holidays</p>
            </div>
          </div>
          {loadingAudit ? (
            <div className="py-10 text-center text-xs text-zinc-400">Loading audit logs...</div>
          ) : auditLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">No audit events logged yet.</div>
          ) : (
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-2xl overflow-hidden">
              {auditLogs.map((log) => (
                <div key={log._id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-bold uppercase mr-2">
                      {log.entityType}
                    </span>
                    <strong className="text-zinc-950">{log.action}</strong>
                    {log.details && <span className="text-zinc-500 ml-2">— {log.details}</span>}
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono shrink-0">
                    {log.actorName} • {new Date(log.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'overview' && (
        <>
      
      {/* Admin Welcome Banner - JAC MediaLand Dream Zone Obsidian Studio */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden bg-[#09090B] studio-dark-grid rounded-3xl p-6 sm:p-8 text-white shadow-warm-lg flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-zinc-800"
      >
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-zinc-200 text-xs font-bold mb-3 border border-white/15">
            <ShieldCheck className="w-3.5 h-3.5 text-white" />
            <span>Admin Management Panel</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            <BlurText text="Today's Attendance Overview" />
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1 font-medium">
            Real-time tracking of employee check-ins, late marks, and leave requests.
          </p>
        </div>

        {/* Attendance Rate Dial */}
        <div className="relative z-10 bg-white/5 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto shrink-0">
          <div className="text-left sm:text-right">
            <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Attendance Rate</span>
            <div className="text-3xl font-black text-white">
              <CountUpNumber value={stats?.attendanceRate || 0} suffix="%" />
            </div>
            <span className="text-[11px] text-zinc-300">
              {stats?.totalClockedIn || 0} of {stats?.totalEmployees || 0} present
            </span>
          </div>
        </div>
      </motion.div>

      {/* Holiday / Non-Working Day Banner */}
      {(stats?.todayHoliday || stats?.isSunday) && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5 font-bold">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {stats.todayHoliday
                ? `Today is a Registered Holiday: ${stats.todayHoliday.name} (${stats.todayHoliday.type})`
                : 'Today is Sunday (Weekend) — Absent count is automatically excluded.'}
            </span>
          </div>
        </div>
      )}

      {/* Pending Regularization Requests Alert */}
      {stats && stats.pendingRegularizations > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center font-black shrink-0">
              {stats.pendingRegularizations}
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-950">
                {stats.pendingRegularizations} Late / Forgot Punch {stats.pendingRegularizations === 1 ? 'Request' : 'Requests'} Pending
              </h4>
              <p className="text-[11px] text-amber-800">Review in Attendance &amp; Photos ➔ Pending Approvals tab.</p>
            </div>
          </div>
          <NavLink
            to="/admin/attendance"
            className="text-xs font-bold text-white flex items-center justify-center gap-1 bg-zinc-950 hover:bg-zinc-800 px-4 py-2 rounded-xl transition-all shrink-0"
          >
            Open Approvals
            <ArrowRight className="w-3.5 h-3.5" />
          </NavLink>
        </div>
      )}

      {/* Pending Leaves Alert */}
      {stats && stats.pendingLeaves > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-white border border-zinc-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-warm-sm"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-white flex items-center justify-center font-black shrink-0">
              {stats.pendingLeaves}
            </div>
            <div>
              <h4 className="text-xs font-bold text-zinc-950">
                {stats.pendingLeaves} Leave {stats.pendingLeaves === 1 ? 'Request' : 'Requests'} Pending Approval
              </h4>
              <p className="text-[11px] text-zinc-500">Team members are awaiting your review.</p>
            </div>
          </div>
          <NavLink
            to="/admin/leaves"
            className="text-xs font-bold text-white flex items-center justify-center gap-1 bg-zinc-950 hover:bg-zinc-800 px-4 py-2 rounded-xl transition-all shadow-sm shrink-0"
          >
            Review Now
            <ArrowRight className="w-3.5 h-3.5" />
          </NavLink>
        </motion.div>
      )}

      {/* Overview Metric Cards */}
      <MotionList className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 sm:gap-4">
        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Total Staff</span>
              <div className="w-8 h-8 rounded-xl bg-zinc-100 flex items-center justify-center">
                <Users className="w-4 h-4 text-zinc-950" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-2">
              <CountUpNumber value={stats?.totalEmployees || 0} />
            </div>
            <span className="text-[11px] text-zinc-500 mt-0.5 block">Active accounts</span>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Present</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-2">
              <CountUpNumber value={stats?.presentCount || 0} />
            </div>
            <span className="text-[11px] text-emerald-700 font-medium mt-0.5 block">On time check-ins</span>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Late Arrivals</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 flex items-center justify-center">
                <Clock className="w-4 h-4 text-amber-700" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-2">
              <CountUpNumber value={stats?.lateCount || 0} />
            </div>
            <span className="text-[11px] text-amber-700 font-medium mt-0.5 block">Past 09:45 AM</span>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">On Leave</span>
              <div className="w-8 h-8 rounded-xl bg-zinc-100 flex items-center justify-center">
                <CalendarOff className="w-4 h-4 text-zinc-700" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-2">
              <CountUpNumber value={stats?.onLeaveCount || 0} />
            </div>
            <span className="text-[11px] text-zinc-500 mt-0.5 block">Approved leaves</span>
          </SpotlightCard>
        </MotionItem>

        <MotionItem className="col-span-2 sm:col-span-1">
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 text-[11px] font-bold uppercase tracking-wider">Absent</span>
              <div className="w-8 h-8 rounded-xl bg-rose-50 flex items-center justify-center">
                <UserX className="w-4 h-4 text-rose-600" />
              </div>
            </div>
            <div className="text-2xl font-black text-zinc-950 mt-2">
              <CountUpNumber value={stats?.absentCount || 0} />
            </div>
            <span className="text-[11px] text-rose-600 font-medium mt-0.5 block">Pending punch</span>
          </SpotlightCard>
        </MotionItem>
      </MotionList>

      {/* 7-Day Attendance Trend Chart */}
      {stats?.weeklyTrend && stats.weeklyTrend.length > 0 && (
        <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-zinc-950 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-zinc-950" />
                7-Day Attendance Trend
              </h3>
              <p className="text-xs text-zinc-500">Daily check-in rate across the last 7 days</p>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-36 pt-4">
            {stats.weeklyTrend.map((day) => (
              <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-bold text-zinc-700">{day.rate}%</span>
                <div className="w-full max-w-[36px] bg-zinc-100 rounded-xl h-20 flex items-end overflow-hidden border border-zinc-200">
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(4, day.rate)}%` }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    className="w-full bg-zinc-950 rounded-t-lg"
                    title={`${day.date}: ${day.present} present, ${day.late} late`}
                  />
                </div>
                <span className="text-[10px] font-bold text-zinc-500">{day.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Feed: Today's Verified Check-ins with Photos */}
      <div className="bg-white rounded-3xl border border-zinc-200 shadow-warm-sm p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="text-base font-bold text-zinc-950 flex items-center gap-2">
              <Camera className="w-5 h-5 text-zinc-950" />
              Live Check-In Feed &amp; Verified Photos
            </h3>
            <p className="text-xs text-zinc-500 font-medium">
              Real-time employee selfies captured during clock in/out today
            </p>
          </div>
          <NavLink
            to="/admin/attendance"
            className="text-xs font-bold text-zinc-950 hover:text-zinc-600 flex items-center gap-1 hover:underline self-start sm:self-auto"
          >
            View Master Sheet
            <ArrowRight className="w-3.5 h-3.5" />
          </NavLink>
        </div>

        {loading ? (
          <div className="py-12 text-center text-[#71717A] text-xs">
            Loading live attendance feed...
          </div>
        ) : !stats?.recentCheckIns || stats.recentCheckIns.length === 0 ? (
          <div className="py-12 text-center text-[#71717A] text-xs">
            No check-ins recorded yet for today.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {stats.recentCheckIns.map((rec) => {
              const clockInPhoto = rec.clockIn?.photo;
              const clockOutPhoto = rec.clockOut?.photo;
              return (
                <div
                  key={rec._id}
                  className="group bg-[#F4F4F5]/50 border border-[#E4E4E7] rounded-2xl p-4 flex flex-col justify-between hover:border-[#09090B] hover:bg-[#FFFFFF] hover:-translate-y-0.5 hover:shadow-warm-md transition-all duration-300"
                >
                  {/* Photo Thumbnail */}
                  <div className="relative aspect-video bg-[#09090B] rounded-xl overflow-hidden mb-3 border border-[#E4E4E7]">
                    {clockInPhoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPhoto({
                            url: clockInPhoto,
                            title: `Clock-In: ${rec.user?.name || 'Staff'}`,
                            employee: rec.user?.name || 'Staff',
                            employeeId: rec.user?.employeeId || '—',
                            time: rec.clockIn?.timestamp,
                          })
                        }
                        className="w-full h-full relative cursor-pointer overflow-hidden"
                      >
                        <img
                          src={getPhotoUrl(clockInPhoto)}
                          alt={rec.user?.name || 'Employee'}
                          className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-[#09090B]/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[#FFFFFF] text-[11px] font-bold transition-opacity backdrop-blur-[2px]">
                          Inspect Selfie
                        </div>
                      </button>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#71717A] text-xs">
                        No photo
                      </div>
                    )}

                    <div className="absolute top-2 left-2 flex items-center gap-1.5">
                      <StatusBadge status={rec.status} />
                      {rec.clockIn?.location && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#09090B]/80 text-[#FFFFFF] backdrop-blur-md border border-white/20 shadow-xs">
                          {rec.clockIn.location}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Employee Info */}
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-[#09090B] text-xs truncate">
                        {rec.user?.name || 'Staff Member'}
                      </h4>
                      <span className="text-[10px] font-bold text-[#71717A]">
                        {rec.user?.employeeId || '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#52525B] truncate">
                      {rec.user?.department || 'General'}
                    </div>

                    <div className="mt-3 pt-3 border-t border-[#E4E4E7] flex items-center justify-between text-[11px] text-[#52525B]">
                      <span>Clock In:</span>
                      <span className="font-bold text-[#09090B] font-mono">
                        {formatTimeSafe(rec.clockIn?.timestamp)}
                      </span>
                    </div>

                    {rec.clockOut?.timestamp && (
                      <div className="flex items-center justify-between text-[11px] text-[#52525B] mt-1">
                        <span>Clock Out:</span>
                        <span className="font-bold text-[#09090B] font-mono">
                          {formatTimeSafe(rec.clockOut.timestamp)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Payslip Modal */}
      <PayslipModal
        isOpen={Boolean(selectedPayslip)}
        onClose={() => setSelectedPayslip(null)}
        data={selectedPayslip}
        month={payrollMonth}
      />

      {/* Photo Inspector Modal */}
      {selectedPhoto && (
        <PhotoModal
          photoUrl={selectedPhoto.url}
          title={selectedPhoto.title}
          meta={{
            employee: selectedPhoto.employee,
            employeeId: selectedPhoto.employeeId,
            time: selectedPhoto.time,
          }}
          onClose={() => setSelectedPhoto(null)}
        />
      )}
        </>
      )}

    </div>
  );
}

