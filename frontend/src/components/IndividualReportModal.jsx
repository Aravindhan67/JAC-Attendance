import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { formatDateSafe, formatTimeSafe } from '../utils/dateFormat';
import { exportIndividualEmployeeExcel } from '../utils/excelExport';
import StatusBadge from './StatusBadge';
import PhotoModal from './PhotoModal';
import {
  FileSpreadsheet,
  Calendar,
  User as UserIcon,
  Download,
  X,
  RefreshCw,
  AlertCircle,
  Camera,
  Eye,
} from 'lucide-react';

// Helper to format date as YYYY-MM-DD in local time without UTC offset drift
const formatDateLocal = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export default function IndividualReportModal({
  isOpen,
  onClose,
  initialEmployee = null,
}) {
  const [employees, setEmployees] = useState([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [rangePreset, setRangePreset] = useState('this-month'); // 'this-month' | 'last-month' | 'last-30' | 'custom'

  // Default dates: First day of current month to Last day of current month in local time
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [startDate, setStartDate] = useState(formatDateLocal(new Date(currentYear, currentMonth, 1)));
  const [endDate, setEndDate] = useState(formatDateLocal(new Date(currentYear, currentMonth + 1, 0)));

  // Report & preview data
  const [reportData, setReportData] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState('attendance'); // 'attendance' | 'leaves'
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  // Fetch employees list on open
  useEffect(() => {
    if (!isOpen) return;

    const loadEmployees = async () => {
      try {
        const res = await api.get('/employees');
        if (res.data.success) {
          setEmployees(res.data.data);
          if (initialEmployee?._id) {
            setSelectedEmpId(initialEmployee._id);
          } else if (res.data.data.length > 0 && !selectedEmpId) {
            setSelectedEmpId(res.data.data[0]._id);
          }
        }
      } catch (err) {
        console.error('Failed to load employees for report:', err);
      }
    };

    loadEmployees();
  }, [isOpen, initialEmployee]);

  // Handle Preset Changes in local timezone
  const handlePresetChange = (preset) => {
    setRangePreset(preset);
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();

    if (preset === 'this-month') {
      setStartDate(formatDateLocal(new Date(y, m, 1)));
      setEndDate(formatDateLocal(new Date(y, m + 1, 0)));
    } else if (preset === 'last-month') {
      setStartDate(formatDateLocal(new Date(y, m - 1, 1)));
      setEndDate(formatDateLocal(new Date(y, m, 0)));
    } else if (preset === 'last-30') {
      const prevDate = new Date();
      prevDate.setDate(today.getDate() - 30);
      setStartDate(formatDateLocal(prevDate));
      setEndDate(formatDateLocal(today));
    }
  };

  // Fetch preview data with automatic fallback to /attendance/all
  useEffect(() => {
    if (!isOpen || !selectedEmpId || !startDate || !endDate) return;

    let isMounted = true;
    const fetchPreview = async () => {
      setLoadingPreview(true);
      setErrorMsg('');

      const emp = employees.find((e) => e._id === selectedEmpId) || initialEmployee;

      try {
        // Primary Attempt: Try dedicated individual report endpoint
        const res = await api.get(
          `/attendance/report/employee/${selectedEmpId}?startDate=${startDate}&endDate=${endDate}`
        );
        if (isMounted && res.data.success) {
          setReportData(res.data.data);
          return;
        }
      } catch (primaryErr) {
        // Fallback: If dedicated endpoint is 404 (e.g. backend still deploying), fetch from /attendance/all and aggregate
        try {
          const allRes = await api.get(`/attendance/all`);
          if (isMounted && allRes.data.success) {
            const allRecords = allRes.data.data || [];
            
            // Filter by selected employee and date range
            const filtered = allRecords.filter((r) => {
              const matchesUser =
                r.user?._id === selectedEmpId ||
                r.user?.employeeId === emp?.employeeId;
              const matchesDate = r.date >= startDate && r.date <= endDate;
              return matchesUser && matchesDate;
            });

            // Sort ascending by date
            filtered.sort((a, b) => (a.date > b.date ? 1 : -1));

            // Aggregate metrics
            const totalDays = filtered.length;
            const totalPresent = filtered.filter((r) => r.status === 'present').length;
            const totalLate = filtered.filter((r) => r.status === 'late').length;
            const totalHalfDay = filtered.filter((r) => r.status === 'half-day').length;
            const totalAbsent = filtered.filter((r) => r.status === 'absent').length;
            const totalHours = filtered.reduce((acc, curr) => acc + (curr.totalHours || 0), 0);
            const avgDailyHours = totalDays > 0 ? Math.round((totalHours / totalDays) * 100) / 100 : 0;
            const totalExceptions = filtered.filter(
              (r) =>
                r.exceptionType === 'Late Check-In' ||
                r.exceptionType === 'Forgot Check-In' ||
                r.exceptionType === 'Forgot Check-Out' ||
                r.clockIn?.punchType === 'Late Check-In' ||
                r.clockIn?.punchType === 'Forgot Check-In' ||
                r.clockOut?.punchType === 'Forgot Check-Out'
            ).length;

            setReportData({
              employee: emp,
              records: filtered,
              leaves: [],
              summary: {
                totalDays,
                totalPresent,
                totalLate,
                totalHalfDay,
                totalAbsent,
                totalLeaves: 0,
                totalHours: Math.round(totalHours * 100) / 100,
                avgDailyHours,
                totalExceptions,
              },
            });
            return;
          }
        } catch (fallbackErr) {
          if (isMounted) {
            setErrorMsg(
              fallbackErr.response?.data?.message ||
              primaryErr.response?.data?.message ||
              'Failed to fetch attendance data'
            );
          }
        }
      } finally {
        if (isMounted) setLoadingPreview(false);
      }
    };

    fetchPreview();
    return () => {
      isMounted = false;
    };
  }, [isOpen, selectedEmpId, startDate, endDate, employees]);

  // Download Excel
  const handleDownloadExcel = async () => {
    const currentEmp = reportData?.employee || employees.find((e) => e._id === selectedEmpId);
    if (!currentEmp) {
      setErrorMsg('Please select an employee first.');
      return;
    }

    setGenerating(true);
    try {
      let label = `${startDate} to ${endDate}`;
      if (rangePreset === 'this-month') {
        const [y, m] = startDate.split('-');
        const monthDate = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
        label = monthDate.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      } else if (rangePreset === 'last-month') {
        const [y, m] = startDate.split('-');
        const monthDate = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
        label = monthDate.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      }

      await exportIndividualEmployeeExcel({
        employee: currentEmp,
        records: reportData?.records || [],
        summary: reportData?.summary || {
          totalDays: reportData?.records?.length || 0,
          totalPresent: (reportData?.records || []).filter((r) => r.status === 'present').length,
          totalLate: (reportData?.records || []).filter((r) => r.status === 'late').length,
          totalHalfDay: (reportData?.records || []).filter((r) => r.status === 'half-day').length,
          totalAbsent: (reportData?.records || []).filter((r) => r.status === 'absent').length,
          totalLeaves: 0,
          totalHours: (reportData?.records || []).reduce((acc, curr) => acc + (curr.totalHours || 0), 0),
          avgDailyHours: 0,
          totalExceptions: 0,
        },
        leaves: reportData?.leaves || [],
        period: {
          startDate,
          endDate,
          label,
        },
      });

      onClose();
    } catch (err) {
      console.error('Excel generation error:', err);
      setErrorMsg('Error generating Excel file: ' + err.message);
    } finally {
      setGenerating(false);
    }
  };

  if (!isOpen) return null;

  const currentEmployee = reportData?.employee || employees.find((e) => e._id === selectedEmpId);
  const summary = reportData?.summary;
  const records = reportData?.records || [];
  const leaves = reportData?.leaves || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-[#FFFFFF] rounded-2xl sm:rounded-3xl max-w-4xl w-full border border-[#E4E4E7] shadow-warm-lg overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Modal Header */}
        <div className="bg-[#09090B] p-4 sm:p-5 text-[#FFFFFF] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-center text-[#FFFFFF] shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base text-[#FFFFFF]">Individual Employee Attendance</h3>
              <p className="text-[#A1A1AA] text-[11px]">
                View daily attendance logs, hours &amp; selfies directly in portal (or optionally export Excel)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFFFFF] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FAF0ED] border border-[#EAC7BF] text-[#9C3F2B] text-xs flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#18181B]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Employee Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-[#09090B] flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-[#09090B]" />
              Select Employee
            </label>
            <select
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="w-full text-xs p-3 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl font-bold text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]/20 focus:border-[#18181B] cursor-pointer"
            >
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeId}) — {emp.department}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Date Range Presets & Inputs */}
          <div className="space-y-2">
            <label className="text-xs font-black text-[#09090B] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#09090B]" />
              Reporting Period
            </label>
            
            {/* Quick Presets */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'this-month', label: 'This Month' },
                { id: 'last-month', label: 'Last Month' },
                { id: 'last-30', label: 'Last 30 Days' },
                { id: 'custom', label: 'Custom' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetChange(p.id)}
                  className={`py-1.5 text-xs font-bold rounded-xl border transition-all ${
                    rangePreset === p.id
                      ? 'bg-[#09090B] text-[#FFFFFF] border-[#09090B] shadow-xs'
                      : 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7] hover:bg-[#E4E4E7]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Custom Date Pickers */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-[10px] font-bold text-[#71717A] block mb-1">START DATE</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setRangePreset('custom');
                    setStartDate(e.target.value);
                  }}
                  className="w-full text-xs p-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl font-semibold text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]/20 focus:border-[#18181B]"
                />
              </div>
              <div>
                <span className="text-[10px] font-bold text-[#71717A] block mb-1">END DATE</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setRangePreset('custom');
                    setEndDate(e.target.value);
                  }}
                  className="w-full text-xs p-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl font-semibold text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]/20 focus:border-[#18181B]"
                />
              </div>
            </div>
          </div>

          {/* 3. Live Preview & Statistics Card */}
          <div className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-2.5">
              <span className="text-[11px] font-black uppercase text-[#71717A] tracking-wider">
                Report Preview
              </span>
              {loadingPreview && (
                <span className="text-[11px] text-[#09090B] font-bold flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Calculating...
                </span>
              )}
            </div>

            {currentEmployee && (
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B] font-black flex items-center justify-center text-sm shrink-0">
                  {currentEmployee.name?.charAt(0) || 'E'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-[#09090B] truncate">
                    {currentEmployee.name}
                  </div>
                  <div className="text-[11px] text-[#52525B] flex items-center gap-2">
                    <span className="font-mono font-bold text-[#09090B] bg-[#FFFFFF] px-1.5 py-0.2 rounded border border-[#E4E4E7]">
                      {currentEmployee.employeeId}
                    </span>
                    <span>•</span>
                    <span className="truncate">{currentEmployee.department}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Metrics Grid */}
            {summary ? (
              <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                <div className="bg-[#FFFFFF] p-2.5 rounded-xl border border-[#E4E4E7] shadow-xs">
                  <div className="text-[10px] font-bold text-[#71717A] uppercase">Present</div>
                  <div className="text-base font-black text-[#09090B]">{summary.totalPresent}</div>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-xl border border-[#E4E4E7] shadow-xs">
                  <div className="text-[10px] font-bold text-[#71717A] uppercase">Late</div>
                  <div className="text-base font-black text-[#B88B42]">{summary.totalLate}</div>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-xl border border-[#E4E4E7] shadow-xs">
                  <div className="text-[10px] font-bold text-[#71717A] uppercase">Half-Day</div>
                  <div className="text-base font-black text-[#18181B]">{summary.totalHalfDay}</div>
                </div>
                <div className="bg-[#FFFFFF] p-2.5 rounded-xl border border-[#E4E4E7] shadow-xs">
                  <div className="text-[10px] font-bold text-[#71717A] uppercase">Work Hours</div>
                  <div className="text-base font-black text-[#09090B]">{summary.totalHours}h</div>
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-[#71717A]">
                {loadingPreview ? 'Loading attendance data...' : 'No records logged in selected date range.'}
              </div>
            )}

            {/* Extra summary row */}
            {summary && (
              <div className="text-[11px] text-[#52525B] flex flex-wrap items-center justify-between gap-2 pt-1">
                <span>
                  Total Logs: <strong className="text-[#09090B]">{summary.totalDays} days</strong>
                </span>
                <span>
                  Approved Leaves: <strong className="text-[#09090B]">{summary.totalLeaves}</strong>
                </span>
                <span>
                  Avg Daily: <strong className="text-[#09090B]">{summary.avgDailyHours} hrs/day</strong>
                </span>
              </div>
            )}
          </div>

          {/* 4. In-Portal Attendance & Leaves Records Viewer */}
          <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-[#F4F4F5] border-b border-[#E4E4E7]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('attendance')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === 'attendance'
                      ? 'bg-[#09090B] text-white'
                      : 'text-[#52525B] hover:bg-[#E4E4E7]'
                  }`}
                >
                  Attendance Logs ({records.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('leaves')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === 'leaves'
                      ? 'bg-[#09090B] text-white'
                      : 'text-[#52525B] hover:bg-[#E4E4E7]'
                  }`}
                >
                  Leaves ({leaves.length})
                </button>
              </div>
            </div>

            {activeTab === 'attendance' ? (
              records.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#71717A]">
                  {loadingPreview ? 'Loading attendance records...' : 'No attendance records found for this period.'}
                </div>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="sm:hidden divide-y divide-[#E4E4E7] max-h-72 overflow-y-auto">
                    {records.map((r) => (
                      <div key={r._id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#09090B]">
                            {formatDateSafe(r.date, r.date || '—', 'en-US', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                          <StatusBadge status={r.status} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 bg-[#F4F4F5] rounded-lg p-2 text-[11px]">
                          <div>
                            <span className="text-[#71717A] block text-[10px]">In</span>
                            <span className="font-mono font-bold text-[#09090B]">{formatTimeSafe(r.clockIn?.timestamp)}</span>
                          </div>
                          <div>
                            <span className="text-[#71717A] block text-[10px]">Out</span>
                            <span className="font-mono font-bold text-[#09090B]">{formatTimeSafe(r.clockOut?.timestamp)}</span>
                          </div>
                          <div>
                            <span className="text-[#71717A] block text-[10px]">Hours</span>
                            <span className="font-bold text-[#09090B]">{r.totalHours > 0 ? `${r.totalHours}h` : '—'}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#52525B]">
                          <span className="truncate">{r.clockIn?.note || r.adminRemark || r.clockIn?.location || '—'}</span>
                          {r.clockIn?.photo && (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedPhoto({
                                  url: r.clockIn.photo,
                                  title: `${currentEmployee?.name || 'Employee'} (${r.date})`,
                                  time: r.clockIn.timestamp,
                                  date: r.date,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F4F4F5] border border-[#E4E4E7] font-bold text-[#09090B] shrink-0"
                            >
                              <Camera className="w-3 h-3" />
                              Photo
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden sm:block max-h-72 overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#F4F4F5] text-[#52525B] uppercase text-[10px] font-bold border-b border-[#E4E4E7]">
                        <tr>
                          <th className="py-2.5 px-3.5">Date</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Clock In</th>
                          <th className="py-2.5 px-3">Clock Out</th>
                          <th className="py-2.5 px-3">Hours</th>
                          <th className="py-2.5 px-3 text-center">Selfie</th>
                          <th className="py-2.5 px-3.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7]/70">
                        {records.map((r) => (
                          <tr key={r._id} className="hover:bg-[#F4F4F5]/60">
                            <td className="py-2.5 px-3.5 font-semibold text-[#09090B] whitespace-nowrap">
                              {formatDateSafe(r.date, r.date || '—', 'en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5">
                                <StatusBadge status={r.status} />
                                {r.clockIn?.location && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
                                    {r.clockIn.location}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#09090B] whitespace-nowrap">
                              {formatTimeSafe(r.clockIn?.timestamp)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#09090B] whitespace-nowrap">
                              {formatTimeSafe(r.clockOut?.timestamp)}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-[#09090B] whitespace-nowrap">
                              {r.totalHours > 0 ? `${r.totalHours}h` : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              {r.clockIn?.photo ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedPhoto({
                                      url: r.clockIn.photo,
                                      title: `${currentEmployee?.name || 'Employee'} (${r.date})`,
                                      time: r.clockIn.timestamp,
                                      date: r.date,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] text-[11px] font-bold text-[#09090B]"
                                >
                                  <Camera className="w-3 h-3" />
                                  View
                                </button>
                              ) : (
                                <span className="text-[#71717A] text-[11px]">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-[#52525B] max-w-[180px] truncate">
                              {r.clockIn?.note || r.adminRemark || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            ) : leaves.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#71717A]">
                No leave records found in this period.
              </div>
            ) : (
              <div className="divide-y divide-[#E4E4E7] max-h-72 overflow-y-auto">
                {leaves.map((l) => (
                  <div key={l._id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#09090B]">{l.leaveType}</div>
                      <div className="text-[11px] font-mono text-[#52525B]">
                        {formatDateSafe(l.startDate)} — {formatDateSafe(l.endDate)} ({l.totalDays}d)
                      </div>
                      {l.reason && <p className="text-[11px] text-[#52525B] mt-1">{l.reason}</p>}
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Modal Footer Buttons */}
        <div className="p-4 bg-[#F4F4F5] border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={generating || loadingPreview || !currentEmployee}
            onClick={handleDownloadExcel}
            className="px-4 py-2 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#E4E4E7] text-[#09090B] font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-50"
          >
            {generating ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{generating ? 'Exporting...' : 'Export Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#09090B] hover:bg-[#18181B] text-[#FFFFFF] font-bold text-xs transition-colors"
          >
            Close
          </button>
        </div>

      </div>

      {selectedPhoto && (
        <PhotoModal
          photoUrl={selectedPhoto.url}
          title={selectedPhoto.title}
          meta={{
            employee: currentEmployee?.name,
            employeeId: currentEmployee?.employeeId,
            time: selectedPhoto.time,
            date: selectedPhoto.date,
          }}
          onClose={() => setSelectedPhoto(null)}
        />
      )}
    </div>
  );
}
