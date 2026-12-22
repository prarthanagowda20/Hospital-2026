import React, { useState } from 'react';
import { Activity, ShieldCheck, Stethoscope, HeartHandshake, ClipboardList, Lock, User, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ROLES = [
  {
    username: 'admin',
    pass: 'admin123',
    label: 'Hospital Admin',
    desc: 'Full control, room status, approvals & analytics',
    icon: ShieldCheck,
    color: 'from-cyan-500 to-blue-600',
  },
  {
    username: 'doctor',
    pass: 'doctor123',
    label: 'Doctor',
    desc: 'Clinical AI approval, transfers & patient discharge',
    icon: Stethoscope,
    color: 'from-emerald-500 to-teal-600',
  },
  {
    username: 'nurse',
    pass: 'nurse123',
    label: 'Nurse',
    desc: 'Ward monitoring, transfers & cleaning confirmation',
    icon: HeartHandshake,
    color: 'from-violet-500 to-purple-600',
  },
  {
    username: 'reception',
    pass: 'reception123',
    label: 'Receptionist',
    desc: 'Patient registration & AI room allocation requests',
    icon: ClipboardList,
    color: 'from-amber-500 to-orange-600',
  },
];

export default function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('doctor');
  const [password, setPassword] = useState('doctor123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (role) => {
    setUsername(role.username);
    setPassword(role.pass);
    setError('');
    setSubmitting(true);
    try {
      await login(role.username, role.pass);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background atmospheric glow */}
      <div className="absolute -top-40 -left-40 w-[520px] h-[520px] bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-6 items-stretch relative z-10">
        {/* Left Branding & Role Matrix */}
        <div className="glass-panel rounded-3xl p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-6">
              <Activity className="w-4 h-4 animate-pulse" />
              AI-POWERED 3D HOSPITAL COMMAND
            </div>

            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
              AegisMed <span className="text-cyan-400">3D</span>
            </h1>
            <p className="text-slate-400 mt-3 text-sm leading-relaxed">
              Interactive 5-floor 3D digital twin hospital with real-time WebSocket bed tracking,
              AI-driven clinical room allocation, and role-based medical access control.
            </p>
          </div>

          <div className="mt-8">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              One-Click Role Sign-In (Demo Credentials)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_ROLES.map((r) => {
                const Icon = r.icon;
                return (
                  <button
                    key={r.username}
                    type="button"
                    onClick={() => quickLogin(r)}
                    disabled={submitting}
                    className="group text-left p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-700/60 hover:border-cyan-500/50 transition flex items-start gap-2.5"
                  >
                    <div className={`p-2 rounded-lg bg-gradient-to-br ${r.color} text-white shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1">
                        {r.label}
                        <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition" />
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight mt-0.5">{r.desc}</div>
                      <div className="text-[10px] font-mono text-cyan-400 mt-1">
                        {r.username} / {r.pass}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="glass-panel rounded-3xl p-8 flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-white">Staff Authentication</h2>
          <p className="text-sm text-slate-400 mt-1">
            Sign in with your hospital staff credentials to access the 3D Command Center.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                  placeholder="admin, doctor, nurse, or reception"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-400"
                  placeholder="Enter password"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/25 transition disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Sign In to 3D Hospital'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-800 text-xs text-slate-400 flex items-center justify-between">
            <span>5-Floor Digital Twin</span>
            <span>JWT + Role-Based Security</span>
          </div>
        </div>
      </div>
    </div>
  );
}
