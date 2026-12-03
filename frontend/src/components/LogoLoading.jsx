import React from 'react';
import { motion } from 'framer-motion';

export default function LogoLoading({ message = 'Accessing Workspace...' }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#09090B] studio-dark-grid flex items-center justify-center p-4 select-none overflow-hidden">
      {/* Subtle Ambient Radial Glow */}
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.18, 0.3, 0.18] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute w-80 h-80 rounded-full bg-white/15 blur-3xl pointer-events-none"
      />

      {/* Studio Obsidian Loading Plaque */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative bg-[#111113]/90 backdrop-blur-xl rounded-3xl border border-white/15 p-8 max-w-xs w-full shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col items-center text-center"
      >
        {/* Brand Logo with Animated Pulse Ring */}
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-24 h-24 rounded-2xl bg-[#09090B] p-1.5 border border-white/20 shadow-[0_0_25px_rgba(255,255,255,0.12)] flex items-center justify-center mb-5 overflow-hidden"
        >
          <img
            src="/logo.jpg"
            alt="JAC MediaLand"
            className="w-full h-full object-contain rounded-xl"
          />
        </motion.div>

        <h2 className="text-base font-black tracking-tight text-white">
          JAC MediaLand
        </h2>
        <p className="text-[10px] tracking-[0.28em] uppercase text-zinc-400 font-semibold mt-0.5">
          Dream Zone
        </p>

        <p className="text-xs text-zinc-300 font-medium mt-3 mb-5">
          {message}
        </p>

        {/* Animated Monochrome Studio Progress Bar */}
        <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden border border-white/10">
          <motion.div
            animate={{ x: ['-100%', '180%'] }}
            transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
            className="bg-gradient-to-r from-zinc-400 via-white to-zinc-400 h-full rounded-full w-1/2"
          />
        </div>
      </motion.div>
    </div>
  );
}
