import React, { useState } from 'react';
import { User as UserIcon, Lock, Mail, ArrowRight, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import { loginUserApi, registerUserApi } from '../services/api';
import { User } from '../types';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMsg('Please enter a valid email address (e.g. user@example.com)');
        setLoading(false);
        return;
      }

      if (mode === 'login') {
        const user = await loginUserApi(email, password);
        onLoginSuccess(user);
      } else {
        const regRes = await registerUserApi(name, email, password);
        setSuccessMsg(regRes.message || 'Registration successful! Please sign in with your account.');
        setMode('login');
        setPassword('');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] text-[#f8fafc] flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Ambient blue glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#3b82f6]/15 rounded-full blur-3xl pointer-events-none" />

      {/* Main Login/Register Card */}
      <div className="relative w-full max-w-md rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-2xl p-6 sm:p-8 space-y-6">
        {/* Logo & Header */}
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#3b82f6] p-0.5 mx-auto shadow-md shadow-[#3b82f6]/25">
            <div className="w-full h-full bg-black rounded-[10px] flex items-center justify-center">
              <FileText className="w-5 h-5 text-[#3b82f6]" />
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#ffffff]">
            {mode === 'login' ? 'Sign In' : 'Register'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xs mx-auto">
            {mode === 'login'
              ? 'Sign in to access resume evaluations and ATS optimization tools.'
              : 'Create your account to start analyzing resumes with AI.'}
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex rounded-xl bg-[#000000] p-1 text-xs font-semibold border border-[#262626]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`flex-1 py-2.5 rounded-lg transition-all cursor-pointer border ${
              mode === 'login' ? 'bg-[#171717] text-[#3b82f6] border-[#262626] font-bold' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`flex-1 py-2.5 rounded-lg transition-all cursor-pointer border ${
              mode === 'register' ? 'bg-[#171717] text-[#3b82f6] border-[#262626] font-bold' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {/* Banners */}
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-400/10 border border-emerald-400/30 text-emerald-400 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-400/10 border border-red-400/30 text-red-400 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full px-8 py-4 rounded-xl text-sm font-bold text-white bg-[#2563eb] hover:bg-[#1d4ed8] shadow-lg shadow-[#2563eb]/25 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{mode === 'login' ? 'Sign In' : 'Register'}</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </>
            )}
          </button>
        </form>

        {/* Toggle Footer Link */}
        {mode === 'login' ? (
          <div className="text-center text-xs text-slate-400 pt-3 border-t border-[#262626]">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="text-[#3b82f6] hover:text-[#2563eb] font-bold hover:underline cursor-pointer"
            >
              Register now
            </button>
          </div>
        ) : (
          <div className="text-center text-xs text-slate-400 pt-3 border-t border-[#262626]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="text-[#3b82f6] hover:text-[#2563eb] font-bold hover:underline cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
