import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { getPhotoUrl } from '../api/client';
import { LogOut, ShieldCheck, Menu } from 'lucide-react';

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth();
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-zinc-200/90 shadow-[0_1px_12px_rgba(9,9,11,0.04)] transition-all">
      <div className="w-full px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 min-w-0">
        {/* Brand / Logo & Mobile Menu Trigger */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('toggle-mobile-sidebar'))}
            className="md:hidden p-2 -ml-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-950 border border-zinc-200 transition-colors flex items-center justify-center shrink-0"
            title="Open Navigation Menu"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5 stroke-[2.2]" />
          </motion.button>

          <NavLink to={isAdmin ? '/admin' : '/'} className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
            <motion.div
              whileHover={{ scale: 1.05, rotate: -2 }}
              transition={{ type: 'spring', stiffness: 400, damping: 20 }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#09090B] p-0.5 shadow-sm border border-zinc-800 flex items-center justify-center shrink-0 overflow-hidden"
            >
              <img
                src="/logo.jpg"
                alt="JAC MediaLand Logo"
                className="w-full h-full object-contain rounded-lg"
              />
            </motion.div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-black text-zinc-950 tracking-tight text-sm sm:text-base truncate">
                  JAC MediaLand
                </span>
                <span className="hidden sm:inline-flex text-[10px] font-extrabold tracking-[0.18em] uppercase bg-zinc-950 text-white px-2 py-0.5 rounded-full shrink-0">
                  Dream Zone
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-zinc-500 font-medium hidden sm:block truncate">
                Workforce Operations &amp; Studio Registry
              </p>
            </div>
          </NavLink>
        </div>

        {/* Right Section: Time & User Profile */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          {/* Live Studio Clock Badge */}
          <div className="hidden md:flex items-center gap-2.5 bg-zinc-100 border border-zinc-200 px-3 py-1.5 rounded-xl text-xs font-medium text-zinc-900">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-zinc-600">
              {currentTime.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
            <span className="font-mono text-white font-bold bg-zinc-950 px-2 py-0.5 rounded-md">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>

          {/* User info badge with link to Profile */}
          {user && (
            <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-4 border-l border-zinc-200">
              <NavLink
                to="/profile"
                className="flex items-center gap-2 sm:gap-3 text-right group hover:opacity-90 transition-opacity"
                title="View & Edit My Profile"
              >
                <div>
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs font-bold text-zinc-950 hidden sm:inline group-hover:text-zinc-600 transition-colors">
                      {user.name}
                    </span>
                    {isAdmin ? (
                      <span className="text-[10px] bg-zinc-950 text-white font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-zinc-300" />
                        Admin
                      </span>
                    ) : (
                      <span className="text-[10px] bg-zinc-100 text-zinc-900 font-bold px-2 py-0.5 rounded-full border border-zinc-200">
                        {user.employeeId}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-500 hidden sm:block font-medium truncate max-w-[150px]">
                    {user.designation || user.department}
                  </div>
                </div>

                {/* Avatar with monochrome studio ring */}
                <motion.div
                  whileHover={{ scale: 1.06 }}
                  className="w-9 h-9 rounded-full bg-white border-2 border-zinc-950 p-0.5 shadow-xs shrink-0 flex items-center justify-center"
                >
                  {user.profileImage ? (
                    <img src={getPhotoUrl(user.profileImage)} alt={user.name} className="w-full h-full object-cover rounded-full" />
                  ) : (
                    <span className="bg-zinc-950 w-full h-full rounded-full flex items-center justify-center text-white font-black text-xs">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </span>
                  )}
                </motion.div>
              </NavLink>

              {/* Logout Button */}
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={logout}
                title="Sign Out"
                className="text-zinc-500 hover:text-zinc-950 p-2 rounded-xl hover:bg-zinc-100 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </motion.button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
