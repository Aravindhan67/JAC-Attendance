import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  CalendarCheck2,
  CalendarOff,
  Users,
  Camera,
  CheckSquare,
  User,
} from 'lucide-react';

export default function BottomNav() {
  const { user, isAdmin } = useAuth();
  const location = useLocation();

  if (!user) return null;

  const employeeItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
    { to: '/my-attendance', label: 'History', icon: CalendarCheck2 },
    { to: '/', label: 'Check In', icon: Camera, isCenter: true, exact: true },
    { to: '/my-leaves', label: 'Leaves', icon: CalendarOff },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  const adminItems = [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
    { to: '/admin/tasks', label: 'Tasks', icon: CheckSquare },
    { to: '/admin/leaves', label: 'Leaves', icon: CalendarOff },
    { to: '/admin/employees', label: 'Staff', icon: Users },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  const items = isAdmin ? adminItems : employeeItems;

  return (
    <div className="fixed bottom-3 inset-x-3 z-40 max-w-md mx-auto md:hidden pointer-events-none">
      <nav className="pointer-events-auto relative bg-white/95 backdrop-blur-xl border border-zinc-200 rounded-2xl shadow-[0_12px_32px_rgba(9,9,11,0.14)] px-2.5 py-1.5 transition-all">
        <div className="flex items-center justify-between">
          {items.map((item) => {
            const Icon = item.icon;
            const isMatch = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            const isActive = item.isCenter
              ? isMatch
              : item.to === '/' && !isAdmin
              ? false
              : isMatch;

            if (item.isCenter) {
              return (
                <NavLink
                  key={item.to + item.label}
                  to={item.to}
                  onClick={() => {
                    if (!isAdmin) {
                      window.dispatchEvent(new CustomEvent('open-punch-modal'));
                    }
                  }}
                  className="flex flex-col items-center -mt-5 relative group px-2"
                >
                  <motion.div
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-lg border-2 border-white ${
                      isActive ? 'bg-zinc-950 text-white' : 'bg-zinc-900 text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 stroke-[2.2]" />
                  </motion.div>
                  <span
                    className={`text-[9px] font-extrabold uppercase tracking-wider mt-1 ${
                      isActive ? 'text-zinc-950' : 'text-zinc-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </NavLink>
              );
            }

            return (
              <NavLink
                key={item.to + item.label}
                to={item.to}
                className="flex flex-col items-center justify-center flex-1 py-1 px-1 relative active:scale-95 transition-transform"
              >
                <div className="relative flex items-center justify-center px-3 py-1.5 rounded-xl">
                  {isActive && (
                    <motion.div
                      layoutId="bottom-nav-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 bg-zinc-950 rounded-xl"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 ${
                      isActive ? 'text-white stroke-[2.2]' : 'text-zinc-500 stroke-2'
                    }`}
                  />
                </div>

                <span
                  className={`text-[10px] tracking-tight mt-0.5 font-bold truncate max-w-[64px] ${
                    isActive ? 'text-zinc-950' : 'text-zinc-400'
                  }`}
                >
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
