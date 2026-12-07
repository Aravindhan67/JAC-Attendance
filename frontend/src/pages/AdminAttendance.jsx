import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';
import PhotoModal from '../components/PhotoModal';
import IndividualReportModal from '../components/IndividualReportModal';
import ManualCheckInModal from '../components/ManualCheckInModal';
import { SpotlightCard } from '../components/MotionPrimitives';
import {
  AnalyticsPanel,
  DonutChartCard,
  HorizontalBarCard,
  CHART_COLORS,
} from '../components/AnalyticsCharts';
import {
  Calendar,
  Search,
  Filter,
  Download,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  Check,
  X,
  AlertCircle,
  ShieldCheck,
  Edit3,
  FileSpreadsheet,
  UserCheck,
  MapPin,
} from 'lucide-react';

const getDisplayStatus = (r) => {
  if (!r) return 'absent';
  const isApprovedLate =
    r.approvalStatus === 'approved' &&
    (r.exceptionType === 'Late Check-In' || r.clockIn?.punchType === 'Late Check-In');
  if (r.status === 'late' && !isApprovedLate && r.clockIn?.punchType !== 'Late Check-In') {
    return 'present';
  }
  return r.status;
};

export default function AdminAttendance() {
  const [records, setRecords] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeTab, setActiveTab] = useState('sheet'); // 'sheet' | 'approvals'
  const [loading, setLoading] = useState(true);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [selectedRequestIds, setSelectedRequestIds] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [notification, setNotification] = useState(null);
  const [reportModal, setReportModal] = useState({ isOpen: false, employee: null });
  const [manualCheckInModal, setManualCheckInModal] = useState({
    isOpen: false,
    employee: null,
    defaultDate: '',
  });

  // Review & Action Modal State
  const [actionModal, setActionModal] = useState({
    isOpen: false,
    record: null,
    actionType: 'approve', // 'approve' | 'reject'
    adminRemark: '',
    submitting: false,
  });

  // Filters
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0]);
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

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

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      let url = `/attendance/all?date=${dateFilter}`;
      if (departmentFilter && departmentFilter !== 'All') {
        url += `&department=${encodeURIComponent(departmentFilter)}`;
      }
      if (statusFilter) {
        url += `&status=${statusFilter}`;
      }
      if (search) {
        url += `&employeeId=${encodeURIComponent(search)}`;
      }

      const res = await api.get(url);
      if (res.data.success) {
        setRecords(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPendingRequests = async () => {
    setLoadingRequests(true);
    try {
      const res = await api.get('/attendance/regularize/pending');
      if (res.data.success) {
        setPendingRequests(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load pending regularization requests', err);
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
    fetchPendingRequests();
  }, [dateFilter, departmentFilter, statusFilter]);

  const handleOpenActionModal = (record, actionType) => {
    setActionModal({
      isOpen: true,
      record,
      actionType,
      adminRemark:
        actionType === 'approve'
          ? (record.status === 'late' ? 'Late arrival approved by Admin' : 'Approved by Admin')
          : '',
      submitting: false,
    });
  };

  const handleConfirmAction = async () => {
    const { record, actionType, adminRemark } = actionModal;
    if (!record) return;

    if (actionType === 'reject' && !adminRemark.trim()) {
      showToast('Please provide a reason or note for rejecting this punch.', 'error');
      return;
    }

    setActionModal((prev) => ({ ...prev, submitting: true }));

    try {
      // Check if this record is a pending regularization request
      if (record.approvalStatus === 'pending') {
        const res = await api.put(`/attendance/regularize/${record._id}/review`, {
          status: actionType === 'approve' ? 'approved' : 'rejected',
          adminRemarks: adminRemark || (actionType === 'approve' ? 'Approved by Admin' : 'Rejected by Admin'),
        });
        if (res.data.success) {
          showToast(res.data.message || `Punch request ${actionType === 'approve' ? 'approved' : 'rejected'} successfully.`);
        }
      } else {
        // Direct row-level action (e.g. approving a Late punch or rejecting a punch)
        const newStatus = actionType === 'approve' ? 'present' : 'absent';
        const res = await api.put(`/attendance/${record._id}`, {
          status: newStatus,
          approvalStatus: actionType === 'approve' ? 'approved' : 'rejected',
          adminRemark: adminRemark || (actionType === 'approve' ? 'Approved by Admin' : 'Rejected by Admin'),
        });
        if (res.data.success) {
          showToast(
            actionType === 'approve'
              ? `Attendance for ${record.user?.name || 'Employee'} approved as Present.`
              : `Attendance for ${record.user?.name || 'Employee'} rejected and marked as Absent.`
          );
        }
      }

      setActionModal({ isOpen: false, record: null, actionType: 'approve', adminRemark: '', submitting: false });
      fetchAttendance();
      fetchPendingRequests();
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Action failed', 'error');
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchAttendance();
  };

  // CSV Export feature
  const exportToCSV = () => {
    if (!records.length) {
      alert('No records available to export.');
      return;
    }

    const headers = [
      'Date',
      'Employee ID',
      'Employee Name',
      'Department',
      'Designation',
      'Status',
      'Work Mode',
      'Clock In Time',
      'Clock Out Time',
      'Total Hours',
      'Note / Remark',
    ];

    const rows = records.map((r) => [
      r.date,
      r.user?.employeeId || '',
      `"${r.user?.name || ''}"`,
      `"${r.user?.department || ''}"`,
      `"${r.user?.designation || ''}"`,
      r.status,
      r.clockIn?.location || 'Office',
      r.clockIn?.timestamp ? new Date(r.clockIn.timestamp).toLocaleTimeString() : '',
      r.clockOut?.timestamp ? new Date(r.clockOut.timestamp).toLocaleTimeString() : '',
      r.totalHours || 0,
      `"${(r.clockIn?.note || r.adminRemark || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance_report_${dateFilter}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      
      {/* Toast Notification Banner */}
      {notification && (
        <div
          className={`fixed top-4 inset-x-4 sm:inset-x-auto sm:top-5 sm:right-5 z-50 flex items-center gap-3 px-4 sm:px-5 py-3 rounded-2xl shadow-2xl border text-xs sm:text-sm font-bold transition-all transform animate-bounce ${
            notification.type === 'error'
              ? 'bg-rose-950 text-rose-200 border-rose-500/50'
              : 'bg-zinc-950 text-amber-300 border-amber-400/50'
          }`}
        >
          {notification.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] tracking-tight">Attendance Master Sheet</h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            Audit daily employee punches, verification selfies, and view individual attendance records
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-2.5 w-full lg:w-auto shrink-0">
          {/* Manual Employee Attendance Check-In Button */}
          <button
            type="button"
            onClick={() => setManualCheckInModal({ isOpen: true, employee: null, defaultDate: dateFilter })}
            className="bg-[#FFFFFF] hover:bg-[#F4F4F5] text-[#09090B] text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 border border-[#E4E4E7] whitespace-nowrap"
          >
            <UserCheck className="w-4 h-4 text-[#09090B] shrink-0" />
            Manual Check-In
          </button>

          {/* Individual Employee Attendance Viewer */}
          <button
            type="button"
            onClick={() => setReportModal({ isOpen: true, employee: null })}
            className="bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#FFFFFF] shrink-0" />
            Individual Attendance
          </button>

          {/* Daily CSV Export */}
          <button
            type="button"
            onClick={exportToCSV}
            className="col-span-2 sm:col-span-1 bg-[#09090B] hover:bg-[#18181B] text-[#FFFFFF] text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#E4E4E7] shrink-0" />
            Export Daily CSV
          </button>
        </div>
      </div>

      {/* View Switcher: Master Sheet vs Pending Approvals */}
      <div className="flex items-center gap-2 bg-[#FFFFFF] p-1.5 rounded-2xl border border-[#E4E4E7] shadow-warm-sm w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('sheet')}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'sheet'
              ? 'bg-[#09090B] text-white shadow-xs'
              : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
          }`}
        >
          Attendance Sheet
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('approvals')}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
            activeTab === 'approvals'
              ? 'bg-[#09090B] text-white shadow-xs'
              : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
          }`}
        >
          <span>Pending Approvals</span>
          {pendingRequests.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === 'approvals' ? 'bg-white text-[#09090B]' : 'bg-amber-500 text-white'
            }`}>
              {pendingRequests.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'approvals' ? (
        <div className="bg-white border border-zinc-200 rounded-3xl p-5 sm:p-6 shadow-warm-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
            <h2 className="text-sm sm:text-base font-black text-zinc-950 flex items-center gap-2">
              <Clock className="w-4 h-4 text-zinc-950" />
              Late &amp; Forgot Punch Requests ({pendingRequests.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {pendingRequests.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedRequestIds(
                        selectedRequestIds.length === pendingRequests.length
                          ? []
                          : pendingRequests.map((r) => r._id)
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-bold text-zinc-800"
                  >
                    {selectedRequestIds.length === pendingRequests.length ? 'Clear All' : 'Select All'}
                  </button>
                  {selectedRequestIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={bulkProcessing}
                        onClick={async () => {
                          setBulkProcessing(true);
                          try {
                            const res = await api.post('/attendance/regularize/bulk-review', {
                              ids: selectedRequestIds,
                              status: 'approved',
                            });
                            if (res.data.success) {
                              setSelectedRequestIds([]);
                              fetchPendingRequests();
                              fetchAttendance();
                            }
                          } finally {
                            setBulkProcessing(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-bold disabled:opacity-50"
                      >
                        Approve ({selectedRequestIds.length})
                      </button>
                      <button
                        type="button"
                        disabled={bulkProcessing}
                        onClick={async () => {
                          setBulkProcessing(true);
                          try {
                            const res = await api.post('/attendance/regularize/bulk-review', {
                              ids: selectedRequestIds,
                              status: 'rejected',
                            });
                            if (res.data.success) {
                              setSelectedRequestIds([]);
                              fetchPendingRequests();
                            }
                          } finally {
                            setBulkProcessing(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold disabled:opacity-50"
                      >
                        Reject ({selectedRequestIds.length})
                      </button>
                    </>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={fetchPendingRequests}
                className="text-xs font-bold text-zinc-700 hover:text-zinc-950 flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRequests ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              All Late &amp; Forgot punch requests have been reviewed (0 pending).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {pendingRequests.map((req) => {
                const reqData = req.pendingRequest;
                return (
                  <SpotlightCard
                    key={req._id}
                    className="bg-zinc-50/80 border border-zinc-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedRequestIds.includes(req._id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedRequestIds((prev) => [...prev, req._id]);
                            else setSelectedRequestIds((prev) => prev.filter((id) => id !== req._id));
                          }}
                          className="mt-0.5 rounded border-zinc-300"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-zinc-950 truncate">{req.user?.name}</div>
                          <div className="text-[10px] text-zinc-500 font-mono truncate">
                            {req.user?.employeeId} • {req.user?.department}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                        {reqData?.requestType}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-zinc-200 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Date: <strong className="text-zinc-950">{req.date}</strong></span>
                        <span className="font-mono font-bold text-zinc-950">{formatTimeSafe(reqData?.requestedAt)}</span>
                      </div>
                      <p className="text-[11px] text-zinc-700">{reqData?.note || 'No reason provided'}</p>
                      {reqData?.photo && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({
                              url: reqData.photo,
                              title: `${reqData.requestType} Selfie — ${req.user?.name}`,
                              employee: req.user?.name,
                              employeeId: req.user?.employeeId,
                              time: reqData.requestedAt,
                              date: req.date,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-bold text-[11px] border border-zinc-200 mt-1"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Inspect Selfie
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenActionModal(req, 'reject')}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenActionModal(req, 'approve')}
                        className="flex-1 justify-center px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Attendance Analysis Graphs */}
      {records.length > 0 && (() => {
        const statusCounts = {
          present: records.filter((r) => r.status === 'present').length,
          late: records.filter((r) => r.status === 'late').length,
          halfDay: records.filter((r) => r.status === 'half-day').length,
          absent: records.filter((r) => r.status === 'absent').length,
        };
        const officeCount = records.filter((r) => (r.workMode || 'office') === 'office').length;
        const wfhCount = records.filter((r) => r.workMode === 'wfh').length;
        const deptMap = {};
        records.forEach((r) => {
          const dept = r.user?.department || 'General';
          deptMap[dept] = (deptMap[dept] || 0) + 1;
        });
        const deptData = Object.entries(deptMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.ink }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 5);

        return (
          <AnalyticsPanel
            title="Attendance Analysis Graphs"
            subtitle={`Visual summary for ${dateFilter} (${records.length} records)`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <DonutChartCard
                title="Attendance Status"
                subtitle="Present vs Late vs Half-Day"
                centerLabel="Records"
                data={[
                  { label: 'Present', value: statusCounts.present, color: CHART_COLORS.emerald },
                  { label: 'Late', value: statusCounts.late, color: CHART_COLORS.amber },
                  { label: 'Half-Day', value: statusCounts.halfDay, color: CHART_COLORS.sky },
                  { label: 'Absent', value: statusCounts.absent, color: CHART_COLORS.rose },
                ]}
              />
              <DonutChartCard
                title="Work Mode Split"
                subtitle="Studio Office vs Remote WFH"
                centerLabel="Punches"
                data={[
                  { label: 'Office', value: officeCount, color: CHART_COLORS.ink },
                  { label: 'WFH', value: wfhCount, color: CHART_COLORS.violet },
                ]}
              />
              <HorizontalBarCard
                title="Punches by Department"
                subtitle="Top active departments for selected date"
                data={deptData}
              />
            </div>
          </AnalyticsPanel>
        );
      })()}

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] p-3.5 sm:p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          {/* Date Picker */}
          <div className="flex items-center gap-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-1.5 text-xs flex-1 sm:flex-initial">
            <Calendar className="w-4 h-4 text-[#52525B]" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent text-[#09090B] font-semibold focus:outline-none cursor-pointer w-full"
            />
          </div>

          {/* Department Filter */}
          <div className="flex items-center gap-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-1.5 text-xs flex-1 sm:flex-initial">
            <Filter className="w-3.5 h-3.5 text-[#52525B]" />
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="bg-transparent text-[#09090B] font-semibold focus:outline-none cursor-pointer w-full"
            >
              <option value="All">All Departments</option>
              <option value="Business Development (BDA)">Business Development (BDA)</option>
              <option value="Business Development">Business Development</option>
              <option value="Full Stack Development">Full Stack Development</option>
              <option value="UI/UX Design">UI/UX Design</option>
              <option value="Frontend Development">Frontend Development</option>
              <option value="Backend Development">Backend Development</option>
              <option value="Mobile App Development">Mobile App Development</option>
              <option value="QA & Testing">QA & Testing</option>
              <option value="DevOps & Cloud">DevOps & Cloud</option>
              <option value="IT & Tech Support">IT & Tech Support</option>
              <option value="Administration">Administration</option>
              <option value="Project Management">Project Management</option>
              <option value="Digital Marketing">Digital Marketing</option>
            </select>
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-2 text-xs font-semibold text-[#09090B] focus:outline-none cursor-pointer flex-1 sm:flex-initial"
          >
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="half-day">Half-Day</option>
            <option value="absent">Absent</option>
          </select>
        </div>

        {/* Employee Search */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by ID or Name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="text-xs pl-8 pr-3 py-1.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]/30 text-[#09090B] w-full sm:w-56"
            />
          </div>
          <button
            type="submit"
            className="p-2 bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B] rounded-xl text-xs transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </form>

      </div>

      {/* Master Register: Mobile Card View + Desktop Table */}
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E4E4E7] shadow-warm-sm overflow-hidden">
        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-[#E4E4E7]/70">
          {loading ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              Loading attendance records...
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              No attendance records found matching filters for {dateFilter}.
            </div>
          ) : (
            records.map((r) => {
              const isPending = r.approvalStatus === 'pending';
              const isApproved =
                r.approvalStatus === 'approved' ||
                (r.status === 'present' && r.adminRemark?.includes('Approved'));
              const isAbsent = r.status === 'absent' || r.approvalStatus === 'rejected';

              return (
                <div key={r._id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-[#09090B]">{r.user?.name || 'Unknown'}</div>
                      <div className="text-[11px] text-[#52525B] font-mono">
                        {r.user?.employeeId || '—'} • {r.user?.department || 'General'}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={getDisplayStatus(r)} />
                      {isPending && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-[#F6EFE2] text-[#8A5C1E] border border-[#E5D3B8]">
                          Pending
                        </span>
                      )}
                      {isApproved && (
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-[#F4F4F5] text-[#09090B]">
                          Approved
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[#F4F4F5]/60 rounded-xl p-2.5 border border-[#E4E4E7]/70 text-xs">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#71717A]">In</div>
                      <div className="font-mono font-bold text-[#09090B] mt-0.5">
                        {formatTimeSafe(r.clockIn?.timestamp)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#71717A]">Out</div>
                      <div className="font-mono font-bold text-[#09090B] mt-0.5">
                        {formatTimeSafe(r.clockOut?.timestamp)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#71717A]">Hours</div>
                      <div className="font-bold text-[#09090B] mt-0.5">
                        {r.totalHours > 0 ? `${r.totalHours}h` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {r.clockIn?.photo && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({
                              url: r.clockIn.photo,
                              title: `Clock-In Selfie — ${r.user?.name}`,
                              employee: r.user?.name,
                              employeeId: r.user?.employeeId,
                              time: r.clockIn.timestamp,
                              date: r.date,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F4F5] text-[#09090B] font-bold text-[11px] border border-[#E4E4E7]"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#18181B]" />
                          Selfie
                        </button>
                      )}
                      {r.user && (
                        <button
                          type="button"
                          onClick={() => setReportModal({ isOpen: true, employee: r.user })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F4F5] text-[#09090B] font-bold text-[11px]"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Report
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(!isApproved || isPending) && (
                        <button
                          type="button"
                          onClick={() => openActionModal(r, 'approve')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#09090B] text-[#FFFFFF] font-bold text-[11px]"
                        >
                          Approve
                        </button>
                      )}
                      {!isAbsent && (
                        <button
                          type="button"
                          onClick={() => openActionModal(r, 'reject')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F8ECE9] text-[#8A2418] border border-[#E9C3BC] font-bold text-[11px]"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F5] text-[#52525B] uppercase tracking-wider text-[10px] font-bold border-b border-[#E4E4E7]">
              <tr>
                <th className="py-3.5 pl-4 pr-3">Employee</th>
                <th className="py-3.5 px-3">Department</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Clock In</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Clock Out</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Hours</th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">Selfie</th>
                <th className="py-3.5 pl-3 pr-4">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-slate-400">
                    Loading attendance records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-slate-400">
                    No attendance records found matching filters for {dateFilter}.
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const isLate = r.status === 'late';
                  const isPending = r.approvalStatus === 'pending';
                  const isApproved = r.approvalStatus === 'approved' || (r.status === 'present' && r.adminRemark?.includes('Approved'));
                  const isAbsent = r.status === 'absent' || r.approvalStatus === 'rejected';

                  return (
                    <tr key={r._id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="py-3.5 pl-4 pr-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-zinc-950 truncate max-w-[130px]">{r.user?.name || 'Unknown'}</div>
                            <div className="text-[11px] text-zinc-500 font-mono">
                              {r.user?.employeeId || '—'}
                            </div>
                          </div>
                          {r.user && (
                            <button
                              type="button"
                              title={`Generate Individual Excel Report for ${r.user.name}`}
                              onClick={() => setReportModal({ isOpen: true, employee: r.user })}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors shrink-0"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-zinc-700 max-w-[130px]">
                        <div className="truncate font-medium">{r.user?.department || 'General'}</div>
                        <div className="text-[10px] text-zinc-400 truncate">{r.user?.designation}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={getDisplayStatus(r)} />
                          {r.clockIn?.location && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 border border-zinc-200">
                              {r.clockIn.location}
                            </span>
                          )}
                          {r.clockIn?.coordinates?.lat && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <a
                                href={`https://maps.google.com/?q=${r.clockIn.coordinates.lat},${r.clockIn.coordinates.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[9px] font-bold text-zinc-600 hover:text-zinc-950 underline"
                                title={`GPS: ${r.clockIn.coordinates.lat}, ${r.clockIn.coordinates.lng}`}
                              >
                                <MapPin className="w-2.5 h-2.5" />
                                GPS
                              </a>
                              {r.clockIn?.geofenceStatus === 'verified' && (
                                <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                  On-Site
                                </span>
                              )}
                              {r.clockIn?.geofenceStatus === 'out_of_range' && (
                                <span className="text-[9px] font-extrabold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                  Out of Range ({r.clockIn.distanceMeters}m)
                                </span>
                              )}
                            </div>
                          )}
                          {r.approvalStatus === 'approved' && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              <ShieldCheck className="w-2.5 h-2.5" /> Approved
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-zinc-800 font-mono font-medium whitespace-nowrap">
                        {formatTimeSafe(r.clockIn?.timestamp)}
                      </td>
                      <td className="py-3.5 px-3 text-zinc-800 font-mono font-medium whitespace-nowrap">
                        {formatTimeSafe(r.clockOut?.timestamp)}
                      </td>
                      <td className="py-3.5 px-3 font-bold text-zinc-900 whitespace-nowrap">
                        {r.totalHours > 0 ? `${r.totalHours}h` : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        {r.clockIn?.photo ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPhoto({
                                url: r.clockIn.photo,
                                title: `Clock-In Selfie — ${r.user?.name}`,
                                employee: r.user?.name,
                                employeeId: r.user?.employeeId,
                                time: r.clockIn.timestamp,
                                date: r.date,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-950 hover:bg-zinc-200 border border-zinc-200 font-bold text-[11px] transition-colors whitespace-nowrap"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            View
                          </button>
                        ) : (
                          <span className="text-zinc-400 text-[11px]">No Photo</span>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-4 text-zinc-600 max-w-[180px]">
                        <div className="flex flex-col gap-1 items-start">
                          {((r.exceptionType && r.exceptionType !== 'none') ||
                            (r.clockIn?.punchType && r.clockIn.punchType !== 'Regular')) && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                              {r.exceptionType && r.exceptionType !== 'none'
                                ? r.exceptionType
                                : r.clockIn?.punchType}
                            </span>
                          )}
                          <span className="truncate max-w-[170px] text-[11px]">{r.clockIn?.note || r.adminRemark || '—'}</span>
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Review & Action Confirmation Modal */}
      {actionModal.isOpen && actionModal.record && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] rounded-2xl max-w-md w-full border border-[#E4E4E7] shadow-warm-lg overflow-hidden">
            
            {/* Modal Header */}
            <div
              className={`p-5 flex items-center justify-between text-[#FFFFFF] ${
                actionModal.actionType === 'approve'
                  ? 'bg-[#09090B]'
                  : 'bg-[#18181B]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {actionModal.actionType === 'approve' ? (
                  <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                ) : (
                  <AlertCircle className="w-5 h-5 stroke-[2.5]" />
                )}
                <div>
                  <h3 className="font-black text-base">
                    {actionModal.actionType === 'approve'
                      ? 'Approve Attendance Record'
                      : 'Reject Attendance Record'}
                  </h3>
                  <p className="text-[#FFFFFF]/80 text-[11px]">
                    {actionModal.actionType === 'approve'
                      ? 'Authorize and regularize punch as Present'
                      : 'Disallow punch and mark as Absent'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setActionModal({ isOpen: false, record: null, actionType: 'approve', adminRemark: '', submitting: false })
                }
                className="p-1 rounded-xl bg-black/10 hover:bg-black/20 text-[#FFFFFF] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4">
              
              {/* Employee Summary Card */}
              <div className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#09090B] text-sm">
                    {actionModal.record.user?.name}
                  </span>
                  <span className="font-mono text-[#52525B] font-semibold text-[11px]">
                    {actionModal.record.user?.employeeId}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#E4E4E7] text-[11px] text-[#52525B]">
                  <div>
                    <span className="text-[#71717A] block">Date</span>
                    <strong className="text-[#09090B]">{actionModal.record.date}</strong>
                  </div>
                  <div>
                    <span className="text-[#71717A] block">Clock In</span>
                    <strong className="text-[#09090B]">
                      {actionModal.record.clockIn?.timestamp
                        ? new Date(actionModal.record.clockIn.timestamp).toLocaleTimeString()
                        : '—'}
                    </strong>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#E4E4E7] text-[11px]">
                  <span className="text-[#52525B] font-semibold">Status Change:</span>
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className="px-2 py-0.5 rounded bg-[#F6EFE2] text-[#8A5C1E] capitalize">
                      {actionModal.record.status}
                    </span>
                    <span>➔</span>
                    <span
                      className={`px-2 py-0.5 rounded font-black uppercase text-[10px] ${
                        actionModal.actionType === 'approve'
                          ? 'bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]'
                          : 'bg-[#FAF0ED] text-[#18181B] border border-[#EAC7BF]'
                      }`}
                    >
                      {actionModal.actionType === 'approve' ? 'Present (Approved)' : 'Absent (Rejected)'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Remarks / Reason Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-[#09090B] flex items-center justify-between">
                  <span>
                    Admin Remarks {actionModal.actionType === 'reject' ? '(Required)' : '(Optional)'}
                  </span>
                  <span className="text-[10px] text-[#71717A] font-normal">
                    Visible on employee records
                  </span>
                </label>
                <textarea
                  rows="3"
                  value={actionModal.adminRemark}
                  onChange={(e) =>
                    setActionModal((prev) => ({ ...prev, adminRemark: e.target.value }))
                  }
                  placeholder={
                    actionModal.actionType === 'approve'
                      ? 'e.g. Late arrival accepted due to client visit / traffic'
                      : 'e.g. Unauthorized late arrival exceeding permissible grace period'
                  }
                  className="w-full text-xs p-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#18181B]/20 focus:border-[#18181B] text-[#09090B] resize-none font-medium"
                />
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionModal.submitting}
                  onClick={() =>
                    setActionModal({ isOpen: false, record: null, actionType: 'approve', adminRemark: '', submitting: false })
                  }
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-[#52525B] hover:bg-[#F4F4F5] text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionModal.submitting}
                  onClick={handleConfirmAction}
                  className={`px-5 py-2 rounded-xl text-[#FFFFFF] font-black text-xs shadow-warm-sm flex items-center gap-1.5 transition-all active:scale-95 ${
                    actionModal.actionType === 'approve'
                      ? 'bg-[#09090B] hover:bg-[#18181B]'
                      : 'bg-[#18181B] hover:bg-[#27272A]'
                  }`}
                >
                  {actionModal.submitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : actionModal.actionType === 'approve' ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : (
                    <X className="w-4 h-4 stroke-[3]" />
                  )}
                  {actionModal.submitting
                    ? 'Processing...'
                    : actionModal.actionType === 'approve'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Individual Employee Excel Report Modal */}
      {reportModal.isOpen && (
        <IndividualReportModal
          isOpen={reportModal.isOpen}
          initialEmployee={reportModal.employee}
          onClose={() => setReportModal({ isOpen: false, employee: null })}
        />
      )}

      {/* Manual Check-In / Attendance Override Modal */}
      {manualCheckInModal.isOpen && (
        <ManualCheckInModal
          isOpen={manualCheckInModal.isOpen}
          preselectedEmployee={manualCheckInModal.employee}
          defaultDate={manualCheckInModal.defaultDate || dateFilter}
          existingEmployees={records.map((r) => r.user).filter(Boolean)}
          onClose={() => setManualCheckInModal({ isOpen: false, employee: null, defaultDate: '' })}
          onSuccess={(record, message) => {
            showToast(message || 'Attendance record saved successfully!', 'success');
            fetchAttendance();
            fetchPendingRequests();
          }}
        />
      )}

      {/* Photo Inspector Modal */}
      {selectedPhoto && (
        <PhotoModal
          photoUrl={selectedPhoto.url}
          title={selectedPhoto.title}
          meta={{
            employee: selectedPhoto.employee,
            employeeId: selectedPhoto.employeeId,
            time: selectedPhoto.time,
            date: selectedPhoto.date,
          }}
          onClose={() => setSelectedPhoto(null)}
        />
      )}

    </div>
  );
}
