import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import api, { getPhotoUrl } from '../api/client';
import { formatTimeSafe } from '../utils/dateFormat';
import CameraCaptureModal from '../components/CameraCaptureModal';
import StatusBadge from '../components/StatusBadge';
import PhotoModal from '../components/PhotoModal';
import PayslipModal from '../components/PayslipModal';
import {
  SpotlightCard,
  BlurText,
  CountUpNumber,
  MotionList,
  MotionItem,
} from '../components/MotionPrimitives';
import {
  Camera,
  Clock,
  Calendar,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  LogOut,
  Sparkles,
  MapPin,
  FileText,
  Lock,
  RefreshCw,
  Megaphone,
  Receipt,
} from 'lucide-react';

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const [todayRecord, setTodayRecord] = useState(null);
  const todayRecordRef = useRef(null);
  todayRecordRef.current = todayRecord;
  const [loading, setLoading] = useState(true);
  const [monthStats, setMonthStats] = useState(null);
  const [modalType, setModalType] = useState(null); // 'Clock In' | 'Clock Out' | 'Late / Forgot Check-In' | 'Forgot Check-Out' | null
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [toast, setToast] = useState(null);
  const [serverRules, setServerRules] = useState({
    isPastCheckInCutoff: false,
    isPastCheckOutCutoff: false,
    isCheckInLocked: false,
    isCheckOutLocked: false,
    checkInCutoff: '09:45 AM',
    checkOutCutoff: '07:00 PM',
  });
  const [exceptionQuota, setExceptionQuota] = useState({
    limit: 3,
    used: 0,
    remaining: 3,
    month: '',
  });
  const [notices, setNotices] = useState({ announcements: [], upcomingHolidays: [] });
  const [myPayslip, setMyPayslip] = useState(null);
  const [loadingPayslip, setLoadingPayslip] = useState(false);

  const getShiftCutoffInfo = () => {
    const shiftStr = user?.shiftStartTime || '09:30';
    const [hRaw, mRaw] = String(shiftStr).split(':').map(Number);
    const shiftH = Number.isFinite(hRaw) ? hRaw : 9;
    const shiftM = Number.isFinite(mRaw) ? mRaw : 30;
    const graceCutoffMinutes = shiftH * 60 + shiftM + 15;
    const cutoffH24 = Math.floor(graceCutoffMinutes / 60) % 24;
    const cutoffMin = graceCutoffMinutes % 60;
    const period = cutoffH24 >= 12 ? 'PM' : 'AM';
    const h12 = cutoffH24 % 12 === 0 ? 12 : cutoffH24 % 12;
    const checkInCutoffLabel = `${String(h12).padStart(2, '0')}:${String(cutoffMin).padStart(2, '0')} ${period}`;
    const endStr = user?.shiftEndTime || '18:30';
    const [ehRaw, emRaw] = String(endStr).split(':').map(Number);
    const endH = Number.isFinite(ehRaw) ? ehRaw : 18;
    const endM = Number.isFinite(emRaw) ? emRaw : 30;
    const checkOutCutoffMinutes = Math.max(19 * 60, endH * 60 + endM + 30);
    const outH24 = Math.floor(checkOutCutoffMinutes / 60) % 24;
    const outMin = checkOutCutoffMinutes % 60;
    const outPeriod = outH24 >= 12 ? 'PM' : 'AM';
    const outH12 = outH24 % 12 === 0 ? 12 : outH24 % 12;
    const checkOutCutoffLabel = `${String(outH12).padStart(2, '0')}:${String(outMin).padStart(2, '0')} ${outPeriod}`;

    return { graceCutoffMinutes, checkInCutoffLabel, checkOutCutoffMinutes, checkOutCutoffLabel };
  };

  const getPunchWindowStatus = () => {
    const now = new Date();
    const totalMinutes = now.getHours() * 60 + now.getMinutes();
    const { graceCutoffMinutes, checkOutCutoffMinutes } = getShiftCutoffInfo();
    // 15 minutes after employee's shiftStartTime
    const isPastCheckInCutoff = serverRules.isPastCheckInCutoff || totalMinutes > graceCutoffMinutes;
    // max(19:00, shiftEndTime + 30m)
    const isPastCheckOutCutoff = serverRules.isPastCheckOutCutoff || totalMinutes > checkOutCutoffMinutes;
    const hasRemainingExceptions = (exceptionQuota?.remaining ?? 3) > 0;
    return { isPastCheckInCutoff, isPastCheckOutCutoff, hasRemainingExceptions };
  };

  const getTodayIST = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  const fetchTodayStatus = async (retryCount = 0) => {
    try {
      const res = await api.get('/attendance/today', { params: { _t: Date.now() } });
      if (res.data.success) {
        if (res.data.data) {
          setTodayRecord(res.data.data);
          try {
            sessionStorage.setItem(`jac_today_${user?._id || user?.id}_${getTodayIST()}`, JSON.stringify(res.data.data));
          } catch {}
        } else {
          setTodayRecord((prev) => prev);
        }
        if (res.data.rules) {
          setServerRules(res.data.rules);
        }
        if (res.data.exceptionQuota) {
          setExceptionQuota(res.data.exceptionQuota);
        }
      }
    } catch (err) {
      console.error(err);
      if (retryCount < 2) {
        setTimeout(() => fetchTodayStatus(retryCount + 1), 2000);
      }
    }
  };

  const fetchStats = async () => {
    try {
      const now = new Date();
      const res = await api.get(`/attendance/my-history?month=${now.getMonth() + 1}&year=${now.getFullYear()}`, {
        params: { _t: Date.now() },
      });
      if (res.data.success) {
        setMonthStats(res.data.stats);
        const todayStr = getTodayIST();
        const todayFromHistory = (res.data.data || []).find((r) => r.date === todayStr);
        if (todayFromHistory) {
          setTodayRecord((prev) => (prev?.clockIn?.timestamp ? prev : todayFromHistory));
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchNotices = async () => {
    try {
      const res = await api.get('/announcements/active');
      if (res.data.success && res.data.data) {
        setNotices(res.data.data);
      }
    } catch (err) {
      // Non-blocking
    }
  };

  const handleOpenMyPayslip = async () => {
    setLoadingPayslip(true);
    try {
      const month = new Date().toISOString().slice(0, 7);
      const res = await api.get(`/dashboard/my-payslip?month=${month}`);
      if (res.data.success) {
        setMyPayslip({ data: res.data.data, month: res.data.month });
      }
    } catch (err) {
      showToast('Unable to load payslip right now', 'error');
    } finally {
      setLoadingPayslip(false);
    }
  };

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(`jac_today_${user?._id || user?.id}_${getTodayIST()}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.clockIn?.timestamp) setTodayRecord(parsed);
      }
    } catch {}
    fetchTodayStatus();
    fetchStats();
    fetchNotices();

    const onFocus = () => fetchTodayStatus();
    window.addEventListener('focus', onFocus);
    const poll = setInterval(fetchTodayStatus, 30000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    // Listen to center camera trigger from mobile bottom nav
    const handleOpenPunchModal = () => {
      const currRecord = todayRecordRef.current;
      const { isPastCheckInCutoff, isPastCheckOutCutoff, hasRemainingExceptions } = getPunchWindowStatus();
      if (!currRecord?.clockIn?.timestamp) {
        if (isPastCheckInCutoff) {
          if (!hasRemainingExceptions) {
            showToast('Monthly limit of 3 Late / Forgot Check-ins exhausted. Closed until next month.', 'error');
            return;
          }
          setModalType('Late / Forgot Check-In');
          return;
        }
        setModalType('Clock In');
      } else if (!currRecord?.clockOut?.timestamp) {
        if (isPastCheckOutCutoff) {
          if (!hasRemainingExceptions) {
            showToast('Monthly limit of 3 Late / Forgot punch allowances exhausted. Closed until next month.', 'error');
            return;
          }
          setModalType('Forgot Check-Out');
          return;
        }
        setModalType('Clock Out');
      }
    };

    window.addEventListener('open-punch-modal', handleOpenPunchModal);
    return () => {
      window.removeEventListener('open-punch-modal', handleOpenPunchModal);
    };
  }, [serverRules, exceptionQuota]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleClockAction = async ({ photo, note, location, punchType, coordinates }) => {
    const { isPastCheckInCutoff, isPastCheckOutCutoff, hasRemainingExceptions } = getPunchWindowStatus();
  const { checkInCutoffLabel, checkOutCutoffLabel } = getShiftCutoffInfo();
  const activeCheckInCutoff = serverRules.checkInCutoff || checkInCutoffLabel;
  const activeCheckOutCutoff = serverRules.checkOutCutoff || checkOutCutoffLabel;

    const isClockInAction = modalType?.includes('Clock In') || modalType?.includes('Check-In');

    if (isClockInAction && isPastCheckInCutoff && !hasRemainingExceptions) {
      showToast('Monthly limit of 3 Late / Forgot Check-ins exhausted. Closed until next month.', 'error');
      setModalType(null);
      return;
    }

    if (!isClockInAction && isPastCheckOutCutoff && !hasRemainingExceptions) {
      showToast('Monthly limit of 3 Late / Forgot punch allowances exhausted. Closed until next month.', 'error');
      setModalType(null);
      return;
    }

    try {
      if (isClockInAction) {
        const res = await api.post('/attendance/clock-in', {
          photo,
          note,
          location: location || 'Office',
          coordinates,
          punchType: isPastCheckInCutoff ? (punchType || 'Late Check-In') : (punchType || 'Regular'),
        });
        if (res.data?.data) {
          setTodayRecord(res.data.data);
          try {
            sessionStorage.setItem(`jac_today_${user?._id || user?.id}_${getTodayIST()}`, JSON.stringify(res.data.data));
          } catch {}
        }
        if (res.data?.exceptionQuota) setExceptionQuota(res.data.exceptionQuota);
        showToast(res.data.message || 'Checked In Successfully!');
      } else {
        const res = await api.post('/attendance/clock-out', {
          photo,
          note,
          location: location || 'Office',
          coordinates,
          punchType: isPastCheckOutCutoff ? 'Forgot Check-Out' : (punchType || 'Regular'),
        });
        if (res.data?.data) {
          setTodayRecord(res.data.data);
          try {
            sessionStorage.setItem(`jac_today_${user?._id || user?.id}_${getTodayIST()}`, JSON.stringify(res.data.data));
          } catch {}
        }
        if (res.data?.exceptionQuota) setExceptionQuota(res.data.exceptionQuota);
        showToast(res.data.message || 'Checked Out Successfully!');
      }
      await fetchTodayStatus();
      await fetchStats();
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'Action failed';
      if (errMsg.toLowerCase().includes('already clocked in')) {
        if (err.response?.data?.data) {
          setTodayRecord(err.response.data.data);
        }
        await fetchTodayStatus();
        setModalType(null);
        showToast('You have already checked in today. Switched to Check Out!', 'success');
        return;
      }
      showToast(errMsg, 'error');
      throw err;
    }
  };

  const isPendingApproval = todayRecord?.approvalStatus === 'pending';
  const isClockedIn = Boolean(todayRecord?.clockIn?.timestamp);
  const isClockedOut = Boolean(todayRecord?.clockOut?.timestamp);
  const { isPastCheckInCutoff, isPastCheckOutCutoff, hasRemainingExceptions } = getPunchWindowStatus();
  const { checkInCutoffLabel, checkOutCutoffLabel } = getShiftCutoffInfo();
  const activeCheckInCutoff = serverRules.checkInCutoff || checkInCutoffLabel;
  const activeCheckOutCutoff = serverRules.checkOutCutoff || checkOutCutoffLabel;

  return (
    <div className="space-y-6">
      
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-xs font-semibold shadow-lg transition-all animate-in slide-in-from-top-4 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white shadow-rose-200'
              : 'bg-emerald-600 text-white shadow-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="opacity-80 hover:opacity-100 text-base">✕</button>
        </div>
      )}

      {/* Greeting Banner - JAC MediaLand Dream Zone Obsidian Studio */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden bg-[#09090B] studio-dark-grid rounded-3xl p-6 sm:p-8 text-[#FFFFFF] shadow-warm-lg flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-zinc-800"
      >
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-zinc-200 text-xs font-bold mb-3 border border-white/15">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            <span>{user?.department || 'Operations'} • Dream Zone</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FFFFFF]">
            <BlurText text={`Hello, ${user?.name || 'Team Member'}`} />
          </h1>
          <p className="text-xs sm:text-sm text-[#E4E4E7] mt-1 max-w-lg leading-relaxed">
            Standard shift: <span className="font-bold text-[#FFFFFF]">{user?.shiftStartTime || '09:30'} AM</span> to{' '}
            <span className="font-bold text-[#FFFFFF]">{user?.shiftEndTime || '06:30'} PM</span>. Live camera verification active.
            <br />
            <span className="inline-block mt-2 text-[11px] font-semibold text-[#09090B] bg-[#F4F4F5] px-2.5 py-0.5 rounded-lg border border-[#E4E4E7]">
              Shift Timings: Check-in before <span className="font-bold">{activeCheckInCutoff}</span> • Check-out before <span className="font-bold">{activeCheckOutCutoff}</span>
            </span>
          </p>
        </div>

        {/* Date Card */}
        <div className="relative z-10 bg-white/5 backdrop-blur-md border border-white/15 rounded-2xl p-4 text-center sm:text-right shrink-0">
          <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-extrabold">TODAY'S TIMELINE</div>
          <div className="text-base sm:text-lg font-black text-white mt-0.5">
            {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </div>
          <div className="text-[11px] text-zinc-300 mt-0.5 flex items-center justify-center sm:justify-end gap-1">
            <MapPin className="w-3 h-3 text-white" />
            JAC MediaLand Hub
          </div>
          {isPendingApproval ? (
            <div className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[11px] font-bold">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Awaiting Approval
            </div>
          ) : !isClockedIn ? (
            isPastCheckInCutoff ? (
              hasRemainingExceptions ? (
                <button
                  type="button"
                  onClick={() => setModalType('Late / Forgot Check-In')}
                  className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Late Check-In
                </button>
              ) : (
                <div className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-zinc-400 text-[11px] font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  Check-In Closed
                </div>
              )
            ) : (
              <button
                type="button"
                onClick={() => setModalType('Clock In')}
                className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                Check In
              </button>
            )
          ) : !isClockedOut ? (
            isPastCheckOutCutoff ? (
              hasRemainingExceptions ? (
                <button
                  type="button"
                  onClick={() => setModalType('Forgot Check-Out')}
                  className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Forgot Check-Out
                </button>
              ) : (
                <div className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-zinc-400 text-[11px] font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  Check-Out Closed
                </div>
              )
            ) : (
              <button
                type="button"
                onClick={() => setModalType('Clock Out')}
                className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Check Out
              </button>
            )
          ) : (
            <div className="mt-2.5 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Shift Completed
            </div>
          )}
        </div>
      </motion.div>

      {/* Studio Notice Board & Upcoming Holidays */}
      {(notices.announcements?.length > 0 || notices.upcomingHolidays?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {notices.announcements?.map((a) => (
            <div
              key={a._id}
              className={`rounded-2xl p-4 border shadow-warm-sm flex items-start gap-3 ${
                a.priority === 'important'
                  ? 'bg-zinc-950 text-white border-zinc-800'
                  : 'bg-white text-zinc-950 border-zinc-200'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  a.priority === 'important' ? 'bg-white text-zinc-950' : 'bg-zinc-100 text-zinc-950'
                }`}
              >
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black truncate">{a.title}</span>
                  {a.priority === 'important' && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black uppercase">
                      Important
                    </span>
                  )}
                </div>
                <p className={`text-[11px] mt-0.5 ${a.priority === 'important' ? 'text-zinc-300' : 'text-zinc-600'}`}>
                  {a.message}
                </p>
              </div>
            </div>
          ))}
          {notices.upcomingHolidays?.map((h) => (
            <div
              key={h._id}
              className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 shadow-warm-sm flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-amber-950">Upcoming Holiday: {h.name}</div>
                <div className="text-[11px] font-semibold text-amber-800 mt-0.5">
                  {h.date} • {h.type}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Monthly Exception Quota Card: 3 passes for Late / Forgot Punch */}
      <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-5 sm:p-6 shadow-warm-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] flex items-center justify-center text-[#09090B] shrink-0">
            <Clock className="w-6 h-6 stroke-[2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-[#09090B]">Late & Forgot Punch Allowance</span>
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
                {exceptionQuota.month || 'Monthly Quota'}
              </span>
            </div>
            <p className="text-xs text-[#52525B] mt-0.5">
              Up to <span className="text-[#18181B] font-bold">{exceptionQuota.limit ?? 3} allowances</span> per month for late arrivals (past {activeCheckInCutoff}) or missed punches. Resets on the 1st.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[#F4F4F5] px-4 py-2.5 rounded-xl border border-[#E4E4E7] self-stretch sm:self-auto justify-between sm:justify-end">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: Math.min(10, exceptionQuota.limit ?? 3) }, (_, idx) => idx + 1).map((num) => {
              const isAvailable = num <= (exceptionQuota.remaining ?? 3);
              return (
                <span
                  key={num}
                  title={isAvailable ? `Allowance ${num} Available` : `Allowance ${num} Used`}
                  className={`w-3.5 h-3.5 rounded-full border transition-all ${
                    isAvailable
                      ? 'bg-[#18181B] border-[#27272A]'
                      : 'bg-[#E4E4E7] border-[#D4D4D8] opacity-40'
                  }`}
                />
              );
            })}
          </div>
          <div className="text-right">
            <span className="text-sm font-black text-[#18181B]">
              {exceptionQuota.remaining ?? 3} / {exceptionQuota.limit ?? 3}
            </span>
            <span className="text-[10px] text-[#52525B] block font-semibold">passes left</span>
          </div>
        </div>
      </div>

      {/* Primary Action Card: Clock In / Clock Out */}
      <div className="bg-[#FFFFFF] rounded-2xl p-6 sm:p-8 border border-[#E4E4E7] shadow-warm-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-[#E4E4E7]/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-extrabold tracking-wider text-[#71717A]">PUNCH STATUS</span>
              {isPendingApproval ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F6EFE2] text-[#8A5C1E] border border-[#E5D3B8] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Approval Pending
                </span>
              ) : todayRecord ? (
                <StatusBadge status={todayRecord.status} />
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
                  Not Marked Yet
                </span>
              )}
              {todayRecord?.exceptionType && todayRecord.exceptionType !== 'none' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#F6E7DF] text-[#18181B] border border-[#EAC7BF]">
                  {todayRecord.exceptionType}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-[#09090B] mt-1 tracking-tight">
              {isPendingApproval
                ? `🕒 ${todayRecord.pendingRequest?.requestType || 'Punch'} Request Sent to Admin`
                : !isClockedIn
                ? isPastCheckInCutoff
                  ? hasRemainingExceptions
                    ? '🕒 Late / Forgot Check-In Available'
                    : '⚠️ Check-In Closed (Monthly Quota Reached)'
                  : 'Ready to clock in for your shift?'
                : !isClockedOut
                ? isPastCheckOutCutoff
                  ? hasRemainingExceptions
                    ? '🕒 Forgot Check-Out Available'
                    : '⚠️ Check-Out Closed (Monthly Quota Reached)'
                  : '🟢 Active Shift in Progress'
                : '✨ Day Completed — Great Work!'}
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              {isPendingApproval
                ? `Your ${todayRecord.pendingRequest?.requestType} was sent with your photo and explanation note. Once Admin approves, your punch will be automatically recorded!`
                : !isClockedIn
                ? isPastCheckInCutoff
                  ? hasRemainingExceptions
                    ? `It is past ${activeCheckInCutoff}. You have ${exceptionQuota.remaining} of 3 monthly Late/Forgot passes remaining. Capture photo & provide note to send to Admin.`
                    : 'You have used all 3 Late / Forgot Check-in allowances for this month. Check-in is locked until the 1st of next month.'
                  : `Standard shift check-in active (cutoff: ${activeCheckInCutoff}). Capture photo to log punch.`
                : !isClockedOut
                ? isPastCheckOutCutoff
                  ? hasRemainingExceptions
                    ? `It is past ${activeCheckOutCutoff}. You have ${exceptionQuota.remaining} of ${exceptionQuota.limit ?? 3} monthly allowances available to request checkout from Admin.`
                    : `You have used all ${exceptionQuota.limit ?? 3} Late / Forgot punch allowances for this month. Please contact Admin or HR.`
                  : `Your shift is currently active. Snap your selfie when clocking out at end of workday (cutoff: ${activeCheckOutCutoff}).`
                : 'All shift logs and hours have been recorded in the enterprise registry.'}
            </p>
          </div>

          {/* Action Trigger Button - Warm Terracotta Accent */}
          <div className="w-full sm:w-auto">
            {isPendingApproval ? (
              <div className="w-full sm:w-auto justify-center flex items-center gap-2 bg-[#F6EFE2] border border-[#E5D3B8] text-[#8A5C1E] text-xs font-bold px-5 py-3.5 rounded-xl shadow-xs">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Awaiting Admin Approval</span>
              </div>
            ) : !isClockedIn ? (
              isPastCheckInCutoff ? (
                hasRemainingExceptions ? (
                  <button
                    type="button"
                    onClick={() => setModalType('Late / Forgot Check-In')}
                    className="w-full sm:w-auto justify-center bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] font-black px-6 py-3.5 rounded-xl shadow-warm-sm flex items-center gap-2.5 text-xs transition-all uppercase tracking-wider active:scale-95"
                  >
                    <Clock className="w-4 h-4 stroke-[2.5]" />
                    <span>Late / Forgot Check-In ({exceptionQuota.remaining}/3 Left)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        `Monthly limit of 3 Late / Forgot Check-ins reached. Check-in after ${activeCheckInCutoff} is closed until the 1st of next month.`,
                        'error'
                      )
                    }
                    className="w-full sm:w-auto justify-center bg-[#F4F4F5] text-[#71717A] border border-[#E4E4E7] font-bold px-7 py-3.5 rounded-xl flex items-center gap-3 text-xs transition-all uppercase tracking-wide cursor-not-allowed"
                    title="0 of 3 monthly allowances left"
                  >
                    <Lock className="w-4 h-4 stroke-[2]" />
                    <span>Check-In Closed (3/3 Limit Reached)</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => setModalType('Clock In')}
                  className="w-full sm:w-auto justify-center bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] font-black px-7 py-3.5 rounded-xl shadow-warm-sm flex items-center gap-3 text-xs transition-all uppercase tracking-wide active:scale-95"
                >
                  <Camera className="w-4 h-4 stroke-[2.5]" />
                  Clock In with Photo
                </button>
              )
            ) : !isClockedOut ? (
              isPastCheckOutCutoff ? (
                hasRemainingExceptions ? (
                  <button
                    type="button"
                    onClick={() => setModalType('Forgot Check-Out')}
                    className="w-full sm:w-auto justify-center bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] font-black px-6 py-3.5 rounded-xl shadow-warm-sm flex items-center gap-2.5 text-xs transition-all uppercase tracking-wider active:scale-95"
                  >
                    <Clock className="w-4 h-4 stroke-[2.5]" />
                    <span>Forgot Check-Out ({exceptionQuota.remaining}/3 Left)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      showToast(
                        'Monthly limit of 3 Late / Forgot passes reached. Check-out after 07:00 PM requires admin authorization.',
                        'error'
                      )
                    }
                    className="w-full sm:w-auto justify-center bg-[#F4F4F5] text-[#71717A] border border-[#E4E4E7] font-bold px-7 py-3.5 rounded-xl flex items-center gap-3 text-xs transition-all uppercase tracking-wide cursor-not-allowed"
                    title="0 of 3 monthly allowances left"
                  >
                    <Lock className="w-4 h-4 stroke-[2]" />
                    <span>Check-Out Closed (3/3 Limit Reached)</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => setModalType('Clock Out')}
                  className="w-full sm:w-auto justify-center bg-[#09090B] hover:bg-[#18181B] text-[#FFFFFF] font-black px-7 py-3.5 rounded-xl shadow-warm-sm flex items-center gap-3 text-xs transition-all uppercase tracking-wide active:scale-95"
                >
                  <LogOut className="w-4 h-4 stroke-[2.5]" />
                  Check Out with Photo
                </button>
              )
            ) : (
              <div className="w-full sm:w-auto justify-center flex items-center gap-2 bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B] text-xs font-bold px-5 py-3 rounded-xl shadow-xs">
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                <span>Shift Completed Today</span>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Timeline of Today */}
        {todayRecord && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
            
            {/* Clock-In Log Card */}
            <div className="p-4 bg-[#F4F4F5] rounded-xl border border-[#E4E4E7] flex items-start gap-4">
              {todayRecord.clockIn?.photo ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPhoto({
                      url: todayRecord.clockIn.photo,
                      title: 'Clock-In Selfie',
                      time: todayRecord.clockIn.timestamp,
                    })
                  }
                  className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E4E4E7] shadow-xs hover:opacity-90 relative group"
                >
                  <img
                    src={getPhotoUrl(todayRecord.clockIn.photo)}
                    alt="Clock in selfie"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-[#09090B]/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[#FFFFFF] text-[10px] font-bold transition-opacity">
                    View
                  </div>
                </button>
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#E4E4E7] flex items-center justify-center text-[#71717A] shrink-0">
                  <Camera className="w-6 h-6" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#71717A] uppercase tracking-wider">
                    Clock In Time
                  </span>
                  {todayRecord.clockIn?.location && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]">
                      {todayRecord.clockIn.location}
                    </span>
                  )}
                </div>
                <div className="text-base font-black text-[#09090B] mt-0.5">
                  {formatTimeSafe(todayRecord.clockIn?.timestamp)}
                </div>
                {todayRecord.clockIn?.note && (
                  <p className="text-xs text-[#52525B] italic mt-1 truncate">
                    "{todayRecord.clockIn.note}"
                  </p>
                )}
              </div>
            </div>

            {/* Clock-Out Log Card */}
            <div className="p-4 bg-[#F4F4F5] rounded-xl border border-[#E4E4E7] flex items-start gap-4">
              {todayRecord.clockOut?.photo ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPhoto({
                      url: todayRecord.clockOut.photo,
                      title: 'Clock-Out Selfie',
                      time: todayRecord.clockOut.timestamp,
                    })
                  }
                  className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E4E4E7] shadow-xs hover:opacity-90 relative group"
                >
                  <img
                    src={getPhotoUrl(todayRecord.clockOut.photo)}
                    alt="Clock out selfie"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-[#09090B]/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[#FFFFFF] text-[10px] font-bold transition-opacity">
                    View
                  </div>
                </button>
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#E4E4E7] flex items-center justify-center text-[#71717A] shrink-0">
                  <LogOut className="w-6 h-6" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <span className="text-[11px] font-bold text-[#71717A] uppercase tracking-wider">
                  Clock Out Time
                </span>
                <div className="text-base font-black text-[#09090B] mt-0.5">
                  {formatTimeSafe(todayRecord.clockOut?.timestamp, 'Pending Punch Out')}
                </div>
                {todayRecord.totalHours > 0 && (
                  <p className="text-xs font-semibold text-[#09090B] mt-1">
                    Total Worked: {todayRecord.totalHours} hrs
                  </p>
                )}
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Monthly Statistics Overview - Studio Spotlight Cards */}
      <MotionList className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="text-zinc-500 text-xs font-semibold uppercase tracking-wider">Present Days</div>
            <div className="text-2xl font-black text-zinc-950 mt-1">
              <CountUpNumber value={monthStats?.totalPresent || 0} />
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">This Month</div>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="text-zinc-500 text-xs font-semibold uppercase tracking-wider">Late Marks</div>
            <div className="text-2xl font-black text-amber-600 mt-1">
              <CountUpNumber value={monthStats?.totalLate || 0} />
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Grace: 15 mins</div>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="text-zinc-500 text-xs font-semibold uppercase tracking-wider">Half-Days</div>
            <div className="text-2xl font-black text-zinc-950 mt-1">
              <CountUpNumber value={monthStats?.totalHalfDay || 0} />
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">&lt; 4.5 hrs shift</div>
          </SpotlightCard>
        </MotionItem>

        <MotionItem>
          <SpotlightCard className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-warm-sm h-full">
            <div className="text-zinc-500 text-xs font-semibold uppercase tracking-wider">Total Hours</div>
            <div className="text-2xl font-black text-zinc-950 mt-1">
              <CountUpNumber value={monthStats?.totalHours || 0} decimals={1} suffix=" hrs" />
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Logged work</div>
          </SpotlightCard>
        </MotionItem>
      </MotionList>

      {/* Camera Capture Modal */}
      <CameraCaptureModal
        isOpen={Boolean(modalType)}
        actionType={modalType}
        isException={
          modalType?.includes('Late') ||
          modalType?.includes('Forgot') ||
          (modalType === 'Clock In' && isPastCheckInCutoff) ||
          (modalType === 'Clock Out' && isPastCheckOutCutoff)
        }
        remainingExceptions={exceptionQuota?.remaining ?? 3}
        onClose={() => setModalType(null)}
        onConfirm={handleClockAction}
      />

      {/* Payslip Modal */}
      <PayslipModal
        isOpen={Boolean(myPayslip)}
        onClose={() => setMyPayslip(null)}
        data={myPayslip?.data}
        month={myPayslip?.month}
      />

      {/* Photo Inspector Modal */}
      {selectedPhoto && (
        <PhotoModal
          photoUrl={selectedPhoto.url}
          title={selectedPhoto.title}
          meta={{
            employee: user?.name,
            employeeId: user?.employeeId,
            time: selectedPhoto.time,
          }}
          onClose={() => setSelectedPhoto(null)}
        />
      )}

    </div>
  );
}

