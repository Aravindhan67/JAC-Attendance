import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import api, { getPhotoUrl } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import PhotoModal from '../components/PhotoModal';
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
} from 'lucide-react';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState(null);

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

  return (
    <div className="space-y-6">
      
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

    </div>
  );
}

