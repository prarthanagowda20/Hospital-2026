import React from 'react';
import { Bell, X, CheckCheck, AlertTriangle, Info, CheckCircle2, Siren } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { api } from '../api/client';

const SEV_STYLES = {
  critical: {
    box: 'bg-red-500/15 border-red-500/40',
    icon: Siren,
    iconColor: 'text-red-400',
  },
  warning: {
    box: 'bg-amber-500/15 border-amber-500/40',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  success: {
    box: 'bg-emerald-500/15 border-emerald-500/40',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  info: {
    box: 'bg-cyan-500/10 border-cyan-500/30',
    icon: Info,
    iconColor: 'text-cyan-400',
  },
};

export default function NotificationsDrawer({ isOpen, onClose }) {
  const { notifications, rooms, focusOnRoom, refreshAll } = useHospital();

  if (!isOpen) return null;

  const handleMarkAllRead = async () => {
    await api.markNotificationsRead();
    await refreshAll();
  };

  return (
    <div className="fixed inset-y-4 right-4 z-50 w-[92vw] max-w-md glass-panel rounded-2xl shadow-2xl border border-cyan-500/30 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white">Real-Time Hospital Alerts</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleMarkAllRead}
            className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark Read
          </button>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {notifications.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-10">No notifications yet.</div>
        ) : (
          notifications.map((n) => {
            const sev = SEV_STYLES[n.severity] || SEV_STYLES.info;
            const Icon = sev.icon;
            const matchedRoom = n.room_number
              ? rooms.find((r) => r.room_number === n.room_number)
              : null;
            return (
              <div
                key={n.id}
                className={`p-3 rounded-xl border ${sev.box} ${
                  !n.is_read ? 'ring-1 ring-cyan-400/30' : 'opacity-80'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${sev.iconColor}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-white truncate">{n.title}</div>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {new Date(n.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">{n.message}</p>
                    {matchedRoom && (
                      <button
                        onClick={() => {
                          focusOnRoom(matchedRoom, true);
                          onClose();
                        }}
                        className="mt-2 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 underline"
                      >
                        Locate Room {matchedRoom.room_number} (Floor {matchedRoom.floor_number}) in 3D
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
