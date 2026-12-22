import React, { useState } from 'react';
import {
  Users,
  BedDouble,
  Siren,
  HeartPulse,
  CheckCircle2,
  XCircle,
  Clock,
  History,
  Sparkles,
  LogOut,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export default function DashboardPanel({ onNavigate3D }) {
  const {
    stats,
    rooms,
    patients,
    pendingAllocations,
    history,
    refreshAll,
    focusOnRoom,
    focusOnFloor,
    addToast,
  } = useHospital();
  const { hasPermission } = useAuth();
  const [busyId, setBusyId] = useState(null);
  const [selectedAltRoom, setSelectedAltRoom] = useState({});

  const canApprove = hasPermission('approve_allocation');
  const canConfirmClean = hasPermission('confirm_cleaning');

  const cleaningRooms = rooms.filter((r) => r.status === 'cleaning' || r.status === 'maintenance');
  const emergencyPatients = patients.filter(
    (p) => p.status !== 'discharged' && ['high', 'critical'].includes(p.emergency_level)
  );
  const dischargedPatients = patients.filter((p) => p.status === 'discharged');

  const handleApprove = async (req) => {
    setBusyId(req.id);
    try {
      const targetRoomId = selectedAltRoom[req.id]
        ? Number(selectedAltRoom[req.id])
        : req.selected_room_id || req.suggested_room_id;
      const res = await api.approveAllocation(req.id, targetRoomId, 'Approved via Hospital Dashboard');
      await refreshAll();
      addToast({
        title: 'Allocation Approved',
        message: `${req.patient_name} assigned to Room ${res.suggested_room_number} (Floor ${res.suggested_floor}).`,
        severity: 'success',
      });
      if (res.selected_room_id) {
        onNavigate3D?.();
        setTimeout(() => focusOnRoom(res.selected_room_id, false), 200);
      }
    } catch (err) {
      addToast({ title: 'Approval Error', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req) => {
    setBusyId(req.id);
    try {
      await api.rejectAllocation(req.id, 'Rejected by medical staff');
      await refreshAll();
      addToast({
        title: 'Allocation Rejected',
        message: `Request for ${req.patient_name} returned to waiting queue.`,
        severity: 'warning',
      });
    } catch (err) {
      addToast({ title: 'Error', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCleaning = async (room) => {
    setBusyId(`clean-${room.id}`);
    try {
      await api.confirmCleaning(room.id);
      await refreshAll();
      addToast({
        title: 'Room Available',
        message: `Room ${room.room_number} cleaning confirmed.`,
        severity: 'success',
      });
    } catch (err) {
      addToast({ title: 'Error', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  const statusData = stats?.room_status_counts || {};
  const totalRoomsCount =
    (statusData.available || 0) +
      (statusData.occupied || 0) +
      (statusData.reserved || 0) +
      (statusData.cleaning || 0) +
      (statusData.isolation || 0) || 1;

  return (
    <div className="space-y-5 pb-8">
      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="glass-card rounded-2xl p-4 border-l-4 border-l-cyan-400">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Total Registered</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-1.5 font-mono">
            {stats?.total_registered_patients ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {stats?.admitted_patients ?? 0} active • {stats?.discharged_patients ?? 0} discharged
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border-l-4 border-l-emerald-400">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Available Beds</span>
            <BedDouble className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1.5 font-mono">
            {stats?.available_beds ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            of {stats?.total_beds ?? 0} total hospital beds
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border-l-4 border-l-red-400">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Occupied Beds</span>
            <BedDouble className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-extrabold text-red-400 mt-1.5 font-mono">
            {stats?.occupied_beds ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {stats?.reserved_beds ?? 0} reserved pending approval
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border-l-4 border-l-amber-400">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Emergency Patients</span>
            <Siren className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-amber-400 mt-1.5 font-mono">
            {stats?.emergency_patients_count ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">High & Critical acuity active</div>
        </div>

        <div className="glass-card rounded-2xl p-4 border-l-4 border-l-purple-400 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Available ICU Beds</span>
            <HeartPulse className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-extrabold text-purple-300 mt-1.5 font-mono">
            {stats?.icu_available_beds ?? 0}
            <span className="text-sm font-normal text-slate-400"> / {stats?.icu_total_beds ?? 0}</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {stats?.isolation_available_beds ?? 0} isolation beds free
          </div>
        </div>
      </div>

      {/* Pending AI Staff Approvals + Cleaning Turnaround */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              Pending AI Room Allocation Approvals ({pendingAllocations.length})
            </h3>
            <span className="text-[11px] text-slate-400">Medical Staff Verification Gate</span>
          </div>

          {pendingAllocations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 bg-slate-900/50 rounded-xl border border-slate-800">
              All AI room allocation requests have been reviewed.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingAllocations.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl bg-slate-900/80 border border-amber-500/30 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">{req.patient_name}</span>
                        <span className="font-mono text-[11px] text-cyan-300">{req.patient_code}</span>
                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 font-bold">
                          {req.emergency_level}
                        </span>
                        {req.requires_isolation && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> Isolation
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">{req.patient_condition}</div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-bold text-emerald-300">
                        AI Recommended: Room {req.suggested_room_number} (F{req.suggested_floor})
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {req.suggested_department} • Score {req.ai_score}
                      </div>
                    </div>
                  </div>

                  {req.ai_reasoning?.length > 0 && (
                    <div className="text-[11px] text-slate-300 bg-slate-950/70 rounded-lg p-2 space-y-0.5">
                      {req.ai_reasoning.slice(0, 3).map((r, idx) => (
                        <div key={idx}>• {r}</div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {req.alternatives?.length > 0 ? (
                      <select
                        value={selectedAltRoom[req.id] || ''}
                        onChange={(e) =>
                          setSelectedAltRoom((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="">
                          Keep AI Choice (Room {req.suggested_room_number})
                        </option>
                        {req.alternatives.map((alt) => (
                          <option key={alt.room_id} value={alt.room_id}>
                            Alternative: Rm {alt.room_number} (F{alt.floor_number} • {alt.department})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[11px] text-slate-500">Requested by {req.requested_by}</span>
                    )}

                    {canApprove ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleReject(req)}
                          disabled={busyId === req.id}
                          className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          onClick={() => handleApprove(req)}
                          disabled={busyId === req.id}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve & Allocate
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-amber-300 font-medium">
                        Doctor or Admin approval required
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rooms Awaiting Cleaning / Maintenance */}
        <div className="glass-panel rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <Sparkles className="w-4 h-4 text-blue-400" />
            Cleaning & Maintenance ({cleaningRooms.length})
          </h3>
          {cleaningRooms.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 bg-slate-900/50 rounded-xl border border-slate-800">
              All rooms are sanitized and operational.
            </div>
          ) : (
            <div className="space-y-2.5">
              {cleaningRooms.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-white">
                      Room {r.room_number} • Floor {r.floor_number}
                    </div>
                    <div className="text-[11px] text-blue-300 capitalize">
                      {r.department} ({r.status})
                    </div>
                  </div>
                  {canConfirmClean && (
                    <button
                      onClick={() => handleConfirmCleaning(r)}
                      disabled={busyId === `clean-${r.id}`}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0"
                    >
                      Confirm Clean
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floor-wise Occupancy Chart & Room Status Distribution */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-panel rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white mb-4">Floor-Wise Live Bed Occupancy</h3>
          <div className="space-y-3">
            {(stats?.floor_occupancy || []).map((fl) => (
              <div
                key={fl.floor_number}
                onClick={() => {
                  onNavigate3D?.();
                  focusOnFloor(fl.floor_number);
                }}
                className="cursor-pointer group p-2.5 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 transition"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-white group-hover:text-cyan-300 transition">
                    {fl.name}
                  </span>
                  <span className="font-mono text-slate-300">
                    {fl.occupied_beds}/{fl.total_beds} occupied ({fl.occupancy_pct}%) •{' '}
                    <span className="text-emerald-400">{fl.available_beds} free</span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, fl.occupancy_pct)}%`,
                      backgroundColor: fl.theme_color || '#0ea5e9',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Room Status Breakdown + Emergency Active List */}
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white mb-3">3D Room Status Distribution</h3>
            <div className="space-y-2">
              {[
                { label: 'Available (Green)', count: statusData.available || 0, color: 'bg-emerald-500' },
                { label: 'Occupied (Red)', count: statusData.occupied || 0, color: 'bg-red-500' },
                { label: 'Reserved (Yellow)', count: statusData.reserved || 0, color: 'bg-yellow-500' },
                { label: 'Cleaning/Maint (Blue)', count: statusData.cleaning || 0, color: 'bg-blue-500' },
                { label: 'Isolation (Purple)', count: statusData.isolation || 0, color: 'bg-purple-500' },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{item.label}</span>
                    <span className="font-mono text-white font-semibold">{item.count}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color}`}
                      style={{ width: `${Math.round((item.count / totalRoomsCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
              Active Emergency Patients ({emergencyPatients.length})
            </h4>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {emergencyPatients.map((p) => (
                <div
                  key={p.id}
                  className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div className="truncate">
                    <span className="font-semibold text-white">{p.name}</span>
                    <span className="text-slate-400 ml-1.5">({p.assigned_room_number ? `Rm ${p.assigned_room_number}` : p.status})</span>
                  </div>
                  {p.assigned_room_id && (
                    <button
                      onClick={() => {
                        onNavigate3D?.();
                        focusOnRoom(p.assigned_room_id, true);
                      }}
                      className="text-cyan-400 hover:text-cyan-300 shrink-0 ml-2"
                      title="Locate in 3D"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Allocation History & Discharge Log */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="glass-panel rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-cyan-400" />
            Room Allocation History
          </h3>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="pb-2">Patient</th>
                  <th className="pb-2">Room</th>
                  <th className="pb-2">Action</th>
                  <th className="pb-2">Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-900/50">
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-white">{h.patient_name}</div>
                      <div className="font-mono text-[10px] text-slate-400">{h.patient_code}</div>
                    </td>
                    <td className="py-2 pr-2 text-cyan-300 font-mono">
                      F{h.floor_number} • {h.room_number}
                    </td>
                    <td className="py-2 pr-2">
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 capitalize text-[10px]">
                        {h.action.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2 text-slate-400 truncate max-w-[140px]">{h.performed_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
            <LogOut className="w-4 h-4 text-emerald-400" />
            Patient Discharge Records ({dischargedPatients.length})
          </h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {dischargedPatients.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">No discharged patients yet.</div>
            ) : (
              dischargedPatients.map((p) => (
                <div key={p.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">
                      {p.name}{' '}
                      <span className="font-mono text-xs text-slate-400">({p.patient_code})</span>
                    </span>
                    <span className="text-[11px] text-emerald-400 font-mono">
                      {p.discharged_at ? new Date(p.discharged_at).toLocaleString() : 'Discharged'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1">{p.medical_condition}</div>
                  {p.notes && <div className="text-[11px] text-slate-400 mt-1">{p.notes}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
