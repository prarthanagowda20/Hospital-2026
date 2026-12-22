import React, { useState } from 'react';
import {
  Activity,
  Building2,
  LayoutDashboard,
  Users,
  Bell,
  UserPlus,
  LogOut,
  Wifi,
  WifiOff,
  BedDouble,
  Clock,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HospitalProvider, useHospital } from './context/HospitalContext';
import LoginScreen from './components/LoginScreen';
import HospitalScene from './components/Hospital3D/HospitalScene';
import RoomInspectorModal from './components/RoomInspectorModal';
import PatientRegistrationModal from './components/PatientRegistrationModal';
import DashboardPanel from './components/DashboardPanel';
import PatientsPanel from './components/PatientsPanel';
import NotificationsDrawer from './components/NotificationsDrawer';

function CommandCenter() {
  const { user, logout, hasPermission } = useAuth();
  const {
    stats,
    wsConnected,
    unreadNotifications,
    pendingAllocations,
    toasts,
  } = useHospital();

  const [activeTab, setActiveTab] = useState('3d'); // '3d' | 'dashboard' | 'patients'
  const [registerOpen, setRegisterOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      {/* Top Command Header */}
      <header className="sticky top-0 z-30 glass-panel border-b border-cyan-500/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 shadow-lg shadow-cyan-500/25">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm md:text-base tracking-tight text-white">
                AegisMed <span className="text-cyan-400">3D</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  wsConnected
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/15 text-red-300 border border-red-500/30'
                }`}
              >
                {wsConnected ? <Wifi className="w-2.5 h-2.5" /> : <WifiOff className="w-2.5 h-2.5" />}
                {wsConnected ? 'LIVE SYNC' : 'OFFLINE'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 hidden sm:block">
              5-Floor AI Smart Hospital Management & Spatial Allocation
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setActiveTab('3d')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeTab === '3d'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            3D Hospital
          </button>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeTab === 'dashboard'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Dashboard
            {pendingAllocations.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px] font-bold">
                {pendingAllocations.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('patients')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              activeTab === 'patients'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Patients
          </button>
        </nav>

        {/* Right Quick Stats + Actions + Profile */}
        <div className="flex items-center gap-2">
          <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs">
            <span className="flex items-center gap-1 text-emerald-300 font-mono">
              <BedDouble className="w-3.5 h-3.5" />
              {stats?.available_beds ?? 0} Free Beds
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1 text-amber-300 font-mono">
              <Clock className="w-3.5 h-3.5" />
              {pendingAllocations.length} Pending
            </span>
          </div>

          {hasPermission('register_patient') && (
            <button
              onClick={() => setRegisterOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admit + AI Room</span>
            </button>
          )}

          <button
            onClick={() => setNotifOpen(true)}
            className="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
            title="Real-time Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadNotifications}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white leading-tight">{user.full_name}</div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">
                {user.role}
              </div>
            </div>
            <button
              onClick={logout}
              className="p-2 rounded-xl bg-slate-900 hover:bg-red-500/20 border border-slate-800 hover:border-red-500/40 text-slate-300 hover:text-red-300 transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-3 md:p-4 max-w-[1680px] w-full mx-auto">
        {activeTab === '3d' && (
          <div className="h-[calc(100vh-92px)] min-h-[540px]">
            <HospitalScene />
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardPanel onNavigate3D={() => setActiveTab('3d')} />
        )}

        {activeTab === 'patients' && (
          <PatientsPanel
            onOpenRegister={() => setRegisterOpen(true)}
            onNavigate3D={() => setActiveTab('3d')}
          />
        )}
      </main>

      {/* Interactive Modals & Drawers */}
      <RoomInspectorModal onQuickRegisterForRoom={() => setRegisterOpen(true)} />
      <PatientRegistrationModal isOpen={registerOpen} onClose={() => setRegisterOpen(false)} />
      <NotificationsDrawer isOpen={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Live WebSocket Toasts */}
      <div className="fixed bottom-4 left-4 z-50 space-y-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`glass-panel rounded-xl p-3 border shadow-2xl pointer-events-auto ${
              t.severity === 'critical'
                ? 'border-red-500/60 bg-red-950/80'
                : t.severity === 'warning'
                ? 'border-amber-500/60 bg-amber-950/80'
                : t.severity === 'success'
                ? 'border-emerald-500/60 bg-emerald-950/80'
                : 'border-cyan-500/50'
            }`}
          >
            <div className="text-xs font-bold text-white">{t.title}</div>
            <div className="text-[11px] text-slate-200 mt-0.5">{t.message}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AppGate() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#020617] flex items-center justify-center text-cyan-400 text-sm font-semibold">
        Initializing AegisMed 3D Smart Hospital...
      </div>
    );
  }
  if (!user) return <LoginScreen />;
  return (
    <HospitalProvider>
      <CommandCenter />
    </HospitalProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppGate />
    </AuthProvider>
  );
}
