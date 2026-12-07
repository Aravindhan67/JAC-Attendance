import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { formatDateSafe, formatTimeSafe } from '../utils/dateFormat';
import StatusBadge from '../components/StatusBadge';
import PhotoModal from '../components/PhotoModal';
import { Calendar, Clock, Camera, FileSpreadsheet, ChevronLeft, ChevronRight } from 'lucide-react';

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

export default function MyAttendance() {
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);
  const [exceptionQuota, setExceptionQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/attendance/my-history?month=${selectedMonth}&year=${selectedYear}`);
      if (res.data.success) {
        setRecords(res.data.data);
        setStats(res.data.stats);
        if (res.data.exceptionQuota) {
          setExceptionQuota(res.data.exceptionQuota);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [selectedMonth, selectedYear]);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  return (
    <div className="space-y-6">
      
      {/* Page Title & Month Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] tracking-tight">My Attendance History</h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            View daily punches, verified photos, and total hours worked
          </p>
        </div>

        {/* Month Selector */}
        <div className="flex items-center gap-2 bg-[#FFFFFF] px-3.5 py-2 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
          <Calendar className="w-4 h-4 text-[#18181B]" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="text-xs font-bold text-[#09090B] bg-transparent focus:outline-none cursor-pointer"
          >
            {monthNames.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="text-xs font-bold text-[#09090B] bg-transparent focus:outline-none cursor-pointer border-l border-[#E4E4E7] pl-2"
          >
            {[2025, 2026, 2027].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Banner */}
      {stats && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
              <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Days Logged</span>
              <div className="text-xl font-black text-[#09090B] mt-0.5">{stats.totalDays}</div>
            </div>
            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
              <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Present</span>
              <div className="text-xl font-black text-[#09090B] mt-0.5">{stats.totalPresent}</div>
            </div>
            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
              <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Late Punches</span>
              <div className="text-xl font-black text-[#9C6500] mt-0.5">{stats.totalLate}</div>
            </div>
            <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
              <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Total Hours</span>
              <div className="text-xl font-black text-[#18181B] mt-0.5">{stats.totalHours} hrs</div>
            </div>
          </div>

          {/* Monthly Late & Forgot Punch Passes Banner */}
          {exceptionQuota && (
            <div className="bg-[#F6EFE2] border border-[#DFCBB5] rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-warm-sm">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#18181B]" />
                <span className="font-black text-[#8F5413]">
                  Late & Forgot Check-In Allowance:
                </span>
                <span className="font-bold text-[#8F5413]">
                  {exceptionQuota.used} of 3 used this month ({exceptionQuota.remaining} remaining)
                </span>
              </div>
              <span className="text-[11px] text-[#8F5413]/80 font-semibold">
                Refreshes automatically to 3 on the 1st of every month
              </span>
            </div>
          )}
        </div>
      )}

      {/* Attendance Log: Mobile Card View + Desktop Table */}
      <div className="bg-[#FFFFFF] rounded-3xl border border-[#E4E4E7] shadow-warm-sm overflow-hidden">
        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-[#E4E4E7]/70">
          {loading ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              Loading attendance history...
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              No attendance records found for this period.
            </div>
          ) : (
            records.map((r) => (
              <div key={r._id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-[#09090B]">
                      {formatDateSafe(r.date, r.date || '—', 'en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <StatusBadge status={getDisplayStatus(r)} />
                      {r.clockIn?.location && (
                        <span className="text-[10px] font-semibold text-[#52525B] bg-[#F4F4F5] px-2 py-0.5 rounded border border-[#E4E4E7]">
                          {r.clockIn.location}
                        </span>
                      )}
                      {((r.exceptionType && r.exceptionType !== 'none') ||
                        (r.clockIn?.punchType && r.clockIn.punchType !== 'Regular')) && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F6EFE2] text-[#8F5413] border border-[#DFCBB5]">
                          {r.exceptionType && r.exceptionType !== 'none' ? r.exceptionType : r.clockIn?.punchType}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-[#09090B]">
                      {r.totalHours > 0 ? `${r.totalHours} hrs` : '—'}
                    </div>
                    <div className="text-[10px] text-[#71717A]">Total</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-[#F4F4F5]/60 rounded-xl p-2.5 border border-[#E4E4E7]/70 text-xs">
                  <div>
                    <div className="text-[10px] uppercase font-bold text-[#71717A]">Clock In</div>
                    <div className="font-mono font-bold text-[#09090B] mt-0.5">
                      {formatTimeSafe(r.clockIn?.timestamp)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase font-bold text-[#71717A]">Clock Out</div>
                    <div className="font-mono font-bold text-[#09090B] mt-0.5">
                      {formatTimeSafe(r.clockOut?.timestamp)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <p className="text-[11px] text-[#52525B] truncate flex-1">
                    {r.clockIn?.note || r.adminRemark || 'No remarks'}
                  </p>
                  {r.clockIn?.photo && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPhoto({
                          url: r.clockIn.photo,
                          title: `Clock-In Selfie (${r.date})`,
                          time: r.clockIn.timestamp,
                          date: r.date,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F4F5] text-[#09090B] hover:bg-[#E4E4E7] font-bold text-[11px] transition-colors border border-[#E4E4E7] shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#18181B]" />
                      Selfie
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F5]/70 text-[#52525B] uppercase tracking-wider text-[10px] font-bold border-b border-[#E4E4E7]">
              <tr>
                <th className="py-3.5 px-6">Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Clock In</th>
                <th className="py-3.5 px-4">Clock Out</th>
                <th className="py-3.5 px-4">Hours</th>
                <th className="py-3.5 px-4 text-center">Selfie Photo</th>
                <th className="py-3.5 px-6">Remarks / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]/60">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    Loading attendance history...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    No attendance records found for this period.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F4F4F5]/40 transition-colors">
                    <td className="py-4 px-6 font-semibold text-[#09090B]">
                      {formatDateSafe(r.date, r.date || '—', 'en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={getDisplayStatus(r)} />
                        {r.clockIn?.location && (
                          <span className="text-[10px] font-semibold text-[#52525B] bg-[#F4F4F5] px-1.5 py-0.5 rounded border border-[#E4E4E7]">
                            {r.clockIn.location}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-[#09090B] font-mono text-[11px]">
                      {formatTimeSafe(r.clockIn?.timestamp)}
                    </td>
                    <td className="py-4 px-4 text-[#09090B] font-mono text-[11px]">
                      {formatTimeSafe(r.clockOut?.timestamp)}
                    </td>
                    <td className="py-4 px-4 font-bold text-[#09090B]">
                      {r.totalHours > 0 ? `${r.totalHours} hrs` : '—'}
                    </td>
                    <td className="py-4 px-4 text-center">
                      {r.clockIn?.photo ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({
                              url: r.clockIn.photo,
                              title: `Clock-In Selfie (${r.date})`,
                              time: r.clockIn.timestamp,
                              date: r.date,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F4F5] text-[#09090B] hover:bg-[#E4E4E7] font-bold text-[11px] transition-colors border border-[#E4E4E7]"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#18181B]" />
                          View Photo
                        </button>
                      ) : (
                        <span className="text-[#71717A] text-[11px]">No Photo</span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-[#52525B]">
                      <div className="flex flex-col gap-1 items-start">
                        {((r.exceptionType && r.exceptionType !== 'none') || (r.clockIn?.punchType && r.clockIn.punchType !== 'Regular')) && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F6EFE2] text-[#8F5413] border border-[#DFCBB5]">
                            {r.exceptionType && r.exceptionType !== 'none' ? r.exceptionType : r.clockIn?.punchType}
                          </span>
                        )}
                        <span>{r.clockIn?.note || r.adminRemark || '—'}</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Photo Inspector Modal */}
      {selectedPhoto && (
        <PhotoModal
          photoUrl={selectedPhoto.url}
          title={selectedPhoto.title}
          meta={{
            time: selectedPhoto.time,
            date: selectedPhoto.date,
          }}
          onClose={() => setSelectedPhoto(null)}
        />
      )}

    </div>
  );
}

