import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { getPhotoUrl } from '../api/client';
import {
  LayoutDashboard,
  CalendarCheck2,
  CalendarOff,
  Users,
  Camera,
  CheckSquare,
  User,
  X,
  LogOut,
  ShieldCheck,
} from 'lucide-react';

export default function Sidebar() {
  const { user, isAdmin, logout } = useAuth();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleOpen = () => setIsMobileOpen(true);
    const handleClose = () => setIsMobileOpen(false);
    const handleToggle = () => setIsMobileOpen((prev) => !prev);

    window.addEventListener('open-mobile-sidebar', handleOpen);
    window.addEventListener('close-mobile-sidebar', handleClose);
    window.addEventListener('toggle-mobile-sidebar', handleToggle);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('open-mobile-sidebar', handleOpen);
      window.removeEventListener('close-mobile-sidebar', handleClose);
      window.removeEventListener('toggle-mobile-sidebar', handleToggle);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = isMobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileOpen]);

  const employeeLinks = [
    { to: '/', label: 'Clock In / Dashboard', icon: LayoutDashboard },
    { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/my-attendance', label: 'My Attendance', icon: CalendarCheck2 },
    { to: '/my-leaves', label: 'My Leaves', icon: CalendarOff },
    { to: '/profile', label: 'My Profile', icon: User },
  ];

  const adminLinks = [
    { to: '/admin', label: 'Admin Overview', icon: LayoutDashboard },
    { to: '/admin/tasks', label: 'Task Manager', icon: CheckSquare },
    { to: '/admin/attendance', label: 'Attendance & Photos', icon: Camera },
    { to: '/admin/leaves', label: 'Leave Approvals', icon: CalendarOff },
    { to: '/admin/employees', label: 'Manage Staff', icon: Users },
  ];

  const renderNavGroup = (title, links, onItemClick, layoutPrefix = 'desktop') => (
    <div className="mb-6">
      <div className="text-[10px] uppercase tracking-[0.16em] font-extrabold text-zinc-400 px-3 mb-2">
        {title}
      </div>
      <nav className="space-y-1">
        {links.map((link) => {
          const Icon = link.icon;
          const isEnd = link.to === '/' || link.to === '/admin';
          const active = isEnd
            ? location.pathname === link.to
            : location.pathname.startsWith(link.to);

          return (
            <NavLink
              key={link.to}
              to={link.to}
              end={isEnd}
              onClick={onItemClick}
              className="relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors duration-150"
            >
              {active && (
                <motion.div
                  layoutId={`sidebar-pill-${layoutPrefix}`}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-[#09090B] rounded-xl shadow-sm"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-colors ${
                  active ? 'text-white' : 'text-zinc-500'
                }`}
              />
              <span
                className={`relative z-10 transition-colors ${
                  active ? 'text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {link.label}
              </span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* 1. DESKTOP PERMANENT ASIDE */}
      <aside className="w-64 bg-white border-r border-zinc-200 p-4 shrink-0 hidden md:flex flex-col min-h-[calc(100vh-4rem)]">
        <div className="flex-1">
          {renderNavGroup('Employee Workspace', employeeLinks, undefined, 'desktop')}
          {isAdmin && renderNavGroup('Admin Management', adminLinks, undefined, 'desktop')}
        </div>

        {/* Office Shift Timing Card */}
        <div className="mt-auto pt-4 border-t border-zinc-200 text-xs">
          <div className="bg-zinc-950 text-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              <p className="font-extrabold text-white text-[11px] uppercase tracking-wider">
                Shift Policy
              </p>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed font-medium">
              Standard: <span className="font-bold text-white">09:30 AM – 06:30 PM</span>
              <br />
              Check-In Cutoff: <span className="text-zinc-100 font-bold">09:45 AM</span>
              <br />
              Check-Out Cutoff: <span className="text-zinc-100 font-bold">07:00 PM</span>
            </p>
          </div>
        </div>
      </aside>

      {/* 2. MOBILE SLIDE-IN SIDE NAV DRAWER */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsMobileOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
              aria-hidden="true"
            />

            {/* Drawer Panel */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative w-[82vw] max-w-xs h-full bg-white border-r border-zinc-200 shadow-2xl flex flex-col"
            >
              {/* Drawer Header */}
              <div className="p-4 border-b border-zinc-200 flex items-center justify-between bg-[#09090B] text-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-black p-0.5 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src="/logo.jpg"
                      alt="JAC MediaLand Logo"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-white text-sm tracking-tight">
                        JAC MediaLand
                      </span>
                    </div>
                    <p className="text-[9px] text-zinc-400 font-bold uppercase tracking-[0.2em]">
                      Dream Zone
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5 stroke-[2.2]" />
                </button>
              </div>

              {/* User Profile Mini-Banner */}
              {user && (
                <div className="p-3 border-b border-zinc-200 bg-zinc-50">
                  <NavLink
                    to="/profile"
                    onClick={() => setIsMobileOpen(false)}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-white border border-zinc-200 shadow-xs group hover:border-zinc-950 transition-all"
                  >
                    <div className="w-10 h-10 rounded-full bg-white border-2 border-zinc-950 p-0.5 shrink-0 flex items-center justify-center">
                      {user.profileImage ? (
                        <img
                          src={getPhotoUrl(user.profileImage)}
                          alt={user.name}
                          className="w-full h-full object-cover rounded-full"
                        />
                      ) : (
                        <span className="bg-zinc-950 w-full h-full rounded-full flex items-center justify-center text-white font-black text-xs">
                          {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-zinc-950 truncate">
                          {user.name}
                        </p>
                        {isAdmin ? (
                          <span className="text-[9px] bg-zinc-950 text-white font-extrabold px-1.5 py-0.5 rounded-full flex items-center gap-0.5 shrink-0">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            Admin
                          </span>
                        ) : (
                          <span className="text-[9px] bg-zinc-100 text-zinc-700 font-bold px-1.5 py-0.5 rounded-md shrink-0">
                            {user.employeeId}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-500 truncate font-medium mt-0.5">
                        {user.designation || user.department}
                      </p>
                    </div>
                  </NavLink>
                </div>
              )}

              {/* Scrollable Navigation Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {renderNavGroup('Employee Workspace', employeeLinks, () => setIsMobileOpen(false), 'mobile')}
                {isAdmin && renderNavGroup('Admin Management', adminLinks, () => setIsMobileOpen(false), 'mobile')}

                <div className="pt-2 border-t border-zinc-200 text-xs">
                  <div className="bg-zinc-950 text-white rounded-2xl p-3.5">
                    <p className="font-extrabold text-white text-[11px] mb-1 uppercase tracking-wider">
                      Shift Policy
                    </p>
                    <p className="text-[11px] text-zinc-300 leading-relaxed font-medium">
                      Standard: <span className="font-bold text-white">09:30 AM – 06:30 PM</span>
                      <br />
                      Check-In Cutoff: <span className="text-white font-bold">09:45 AM</span>
                      <br />
                      Check-Out Cutoff: <span className="text-white font-bold">07:00 PM</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-3.5 border-t border-zinc-200 bg-white">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-zinc-100 hover:bg-zinc-200 text-zinc-950 border border-zinc-200 rounded-xl text-xs font-bold transition-all"
                >
                  <LogOut className="w-4 h-4 stroke-[2.2]" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
