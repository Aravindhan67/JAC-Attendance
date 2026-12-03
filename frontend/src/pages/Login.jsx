import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { Lock, Mail, AlertCircle, ArrowRight, Eye, EyeOff, ShieldCheck, KeyRound, CheckCircle2, ArrowLeft } from 'lucide-react';
import LogoLoading from '../components/LogoLoading';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [welcomeName, setWelcomeName] = useState('');

  // Forgot Password OTP Flow
  const [forgotMode, setForgotMode] = useState(false); // false | 'request' | 'verify'
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await login(identifier, password);
      setWelcomeName(data.user?.name || '');
      setIsSuccess(true);

      setTimeout(() => {
        if (data.user.role === 'admin') {
          navigate('/admin');
        } else {
          navigate('/');
        }
      }, 1500);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Login failed. Please verify your credentials.');
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    setResetLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { identifier: resetIdentifier });
      if (res.data.success) {
        setResetMessage(res.data.message);
        setForgotMode('verify');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send verification code.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyReset = async (e) => {
    e.preventDefault();
    setError('');
    setResetLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        identifier: resetIdentifier,
        otp: resetOtp,
        newPassword: resetNewPassword,
      });
      if (res.data.success) {
        setForgotMode(false);
        setResetOtp('');
        setResetNewPassword('');
        setResetMessage(res.data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired code.');
    } finally {
      setResetLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <LogoLoading
        message={
          welcomeName
            ? `Welcome back, ${welcomeName}! Loading your workspace...`
            : 'Authentication verified. Preparing portal...'
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] studio-dark-grid flex flex-col items-center justify-center p-4 relative overflow-hidden selection:bg-white selection:text-black">
      {/* Animated Ambient Studio Glows */}
      <motion.div
        animate={{ scale: [1, 1.12, 1], opacity: [0.12, 0.22, 0.12] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-white/10 blur-3xl pointer-events-none"
      />

      {/* Studio Login Card */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-w-md w-full bg-white rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] p-7 sm:p-10 border border-zinc-200"
      >
        {/* Top Brand Block Matching JAC MediaLand Logo */}
        <div className="text-center mb-7">
          <motion.div
            initial={{ scale: 0.88, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 320, damping: 22 }}
            className="w-20 h-20 mx-auto rounded-2xl bg-[#09090B] p-1.5 border border-zinc-800 shadow-lg flex items-center justify-center mb-4 overflow-hidden"
          >
            <img
              src="/logo.jpg"
              alt="JAC MediaLand Logo"
              className="w-full h-full object-contain rounded-xl"
            />
          </motion.div>

          <h1 className="text-2xl font-black text-zinc-950 tracking-tight">
            JAC MediaLand
          </h1>

          <div className="inline-flex items-center gap-1.5 mt-1.5 px-3 py-0.5 rounded-full bg-zinc-950 text-white">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            <span className="text-[10px] font-extrabold tracking-[0.22em] uppercase">
              Dream Zone • Portal
            </span>
          </div>

          <p className="text-xs text-zinc-500 mt-2.5 font-medium">
            Sign in with your Employee ID, Work Email, or Admin key
          </p>
        </div>

        {/* Success / Info Alert */}
        {resetMessage && !error && (
          <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{resetMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-700 font-semibold"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </motion.div>
        )}

        {forgotMode ? (
          forgotMode === 'request' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-900 mb-1.5">
                  Employee ID, Work Email, or Personal Gmail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="e.g. JAC-007 or name@gmail.com"
                    className="w-full text-xs pl-10 pr-4 py-2.5 bg-zinc-100 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-950/15 focus:border-zinc-950 font-medium text-zinc-950"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={resetLoading}
                className="w-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-md flex items-center justify-center gap-2 text-xs uppercase tracking-wider"
              >
                <KeyRound className="w-4 h-4" />
                <span>{resetLoading ? 'Sending OTP...' : 'Send 6-Digit Reset Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => { setForgotMode(false); setError(''); }}
                className="w-full text-xs font-bold text-zinc-500 hover:text-zinc-950 flex items-center justify-center gap-1 py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyReset} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-900 mb-1.5">
                  6-Digit Verification Code (Sent to Email)
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={resetOtp}
                  onChange={(e) => setResetOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full text-sm tracking-[0.35em] text-center font-mono font-black py-2.5 bg-zinc-100 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:border-zinc-950 text-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-900 mb-1.5">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full text-xs px-4 py-2.5 bg-zinc-100 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:border-zinc-950 font-medium text-zinc-950"
                />
              </div>
              <button
                type="submit"
                disabled={resetLoading}
                className="w-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-md text-xs uppercase tracking-wider"
              >
                {resetLoading ? 'Resetting...' : 'Verify Code & Update Password'}
              </button>
              <button
                type="button"
                onClick={() => { setForgotMode(false); setError(''); }}
                className="w-full text-xs font-bold text-zinc-500 hover:text-zinc-950 flex items-center justify-center gap-1 py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
            </form>
          )
        ) : (
        /* Login Form */
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-900 mb-1.5">
              Employee ID or Work Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. JAC-007 or name@jacmedialand.com"
                className="w-full text-xs pl-10 pr-4 py-2.5 bg-zinc-100 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-950/15 focus:border-zinc-950 transition-all font-medium text-zinc-950 placeholder:text-zinc-400"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-zinc-900">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgotMode('request');
                  setResetIdentifier(identifier);
                  setError('');
                  setResetMessage('');
                }}
                className="text-[11px] font-bold text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full text-xs pl-10 pr-11 py-2.5 bg-zinc-100 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-950/15 focus:border-zinc-950 transition-all font-medium text-zinc-950 placeholder:text-zinc-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 p-1 text-zinc-400 hover:text-zinc-950 rounded-lg transition-colors"
                title={showPassword ? 'Hide password' : 'View password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading}
            className="w-full bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-md flex items-center justify-center gap-2 text-xs transition-all uppercase tracking-wider"
          >
            {loading ? (
              <span>Authenticating...</span>
            ) : (
              <>
                <span>Sign In to Workspace</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </>
            )}
          </motion.button>
        </form>
        )}

        {/* Bottom Studio Note */}
        <div className="mt-6 pt-5 border-t border-zinc-200 flex items-center justify-center gap-2 text-[11px] text-zinc-500 font-medium">
          <ShieldCheck className="w-4 h-4 text-zinc-950 shrink-0" />
          <span>Secured Workforce &amp; Attendance Portal</span>
        </div>
      </motion.div>
    </div>
  );
}
