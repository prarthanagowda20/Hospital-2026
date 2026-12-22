import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  ArrowRightLeft,
  LogOut,
  UserPlus,
  ShieldAlert,
  Brain,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const PRIORITY_COLORS = {
  low: 'bg-slate-700 text-slate-200',
  moderate: 'bg-cyan-500/20 text-cyan-300',
  high: 'bg-amber-500/20 text-amber-300',
  critical: 'bg-red-500/20 text-red-300',
};

const STATUS_PILLS = {
  admitted: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  pending_approval: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  waiting: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  discharged: 'bg-slate-700/60 text-slate-300 border-slate-600',
};

export default function PatientsPanel({ onOpenRegister, onNavigate3D }) {
  const { patients, rooms, refreshAll, focusOnRoom, addToast } = useHospital();
  const { hasPermission } = useAuth();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [transferModalPatient, setTransferModalPatient] = useState(null);
  const [targetRoomId, setTargetRoomId] = useState('');
  const [busyId, setBusyId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (floorFilter !== 'all' && String(p.assigned_floor || '') !== floorFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.patient_code.toLowerCase().includes(q) ||
        p.medical_condition.toLowerCase().includes(q)
      );
    });
  }, [patients, search, statusFilter, floorFilter]);

  const availableRoomsForTransfer = useMemo(
    () =>
      rooms.filter(
        (r) =>
          r.is_allocatable &&
          r.available_beds > 0 &&
          !['cleaning', 'maintenance'].includes(r.status) &&
          r.id !== transferModalPatient?.assigned_room_id
      ),
    [rooms, transferModalPatient]
  );

  const handleDischarge = async (patient) => {
    setBusyId(patient.id);
    try {
      await api.dischargePatient(patient.id, 'Standard clinical discharge completed', true);
      await refreshAll();
      addToast({
        title: 'Patient Discharged',
        message: `${patient.name} discharged. Bed freed and room marked for cleaning.`,
        severity: 'info',
      });
    } catch (err) {
      addToast({ title: 'Discharge Error', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!transferModalPatient || !targetRoomId) return;
    setBusyId(transferModalPatient.id);
    try {
      const updated = await api.transferPatient(
        transferModalPatient.id,
        Number(targetRoomId),
        'Authorized staff room transfer'
      );
      await refreshAll();
      setTransferModalPatient(null);
      addToast({
        title: 'Transfer Completed',
        message: `${updated.name} moved to Room ${updated.assigned_room_number} (Floor ${updated.assigned_floor}).`,
        severity: 'success',
      });
      if (updated.assigned_room_id) {
        onNavigate3D?.();
        setTimeout(() => focusOnRoom(updated.assigned_room_id, true), 200);
      }
    } catch (err) {
      addToast({ title: 'Transfer Failed', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickAISuggest = async (patient) => {
    setBusyId(`ai-${patient.id}`);
    try {
      const suggestion = await api.aiSuggestRoom({
        patient_id: patient.id,
        name: patient.name,
        age: patient.age,
        gender: patient.gender,
        medical_condition: patient.medical_condition,
        symptoms: patient.symptoms,
        emergency_level: patient.emergency_level,
        requires_isolation: patient.requires_isolation,
      });
      if (suggestion.no_suitable_room || !suggestion.recommended_room) {
        addToast({
          title: 'No Suitable Room Available',
          message: suggestion.alert_message || 'All compatible beds are currently occupied.',
          severity: 'critical',
        });
        return;
      }
      await api.createAllocationRequest({
        patient_id: patient.id,
        suggested_room_id: suggestion.recommended_room.room_id,
        selected_room_id: suggestion.recommended_room.room_id,
        ai_score: suggestion.recommended_room.score,
        ai_reasoning: suggestion.recommended_room.reasons,
        alternatives: suggestion.alternatives,
        auto_approve: false,
      });
      await refreshAll();
      addToast({
        title: 'AI Allocation Queued',
        message: `Room ${suggestion.recommended_room.room_number} (F${suggestion.recommended_room.floor_number}) reserved awaiting staff approval.`,
        severity: 'warning',
      });
    } catch (err) {
      addToast({ title: 'AI Error', message: err.message, severity: 'critical' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Search & Filter Toolbar */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient by name, ID (PT-1001), or condition..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            <option value="admitted">Admitted</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="waiting">Waiting</option>
            <option value="discharged">Discharged</option>
          </select>

          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Floors</option>
            {[1, 2, 3, 4, 5].map((f) => (
              <option key={f} value={String(f)}>
                Floor {f}
              </option>
            ))}
          </select>
        </div>

        {hasPermission('register_patient') && (
          <button
            onClick={onOpenRegister}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
          >
            <UserPlus className="w-4 h-4" />
            Register & AI Allocate
          </button>
        )}
      </div>

      {/* Patient Directory Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 uppercase text-[11px] border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Condition & Symptoms</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Location (Floor / Room)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-900/50 transition">
                  <td className="px-4 py-3">
                    <div className="font-bold text-white text-sm">{p.name}</div>
                    <div className="font-mono text-[11px] text-cyan-400">
                      {p.patient_code} • {p.age}y {p.gender}
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                      {p.medical_condition}
                      {p.requires_isolation && (
                        <ShieldAlert className="w-3.5 h-3.5 text-purple-400 shrink-0" title="Isolation Required" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{p.symptoms}</div>
                    {p.notes && (
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">Note: {p.notes}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                        PRIORITY_COLORS[p.emergency_level] || PRIORITY_COLORS.moderate
                      }`}
                    >
                      {p.emergency_level}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {p.assigned_room_number ? (
                      <button
                        onClick={() => {
                          onNavigate3D?.();
                          focusOnRoom(p.assigned_room_id, true);
                        }}
                        className="text-left group"
                      >
                        <div className="font-bold text-cyan-300 group-hover:underline flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          Floor {p.assigned_floor} • Rm {p.assigned_room_number}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.assigned_department} ({p.assigned_bed_label})
                        </div>
                      </button>
                    ) : (
                      <span className="text-slate-500">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${
                        STATUS_PILLS[p.status] || STATUS_PILLS.waiting
                      }`}
                    >
                      {p.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {p.status === 'waiting' && hasPermission('run_ai_allocation') && (
                        <button
                          onClick={() => handleQuickAISuggest(p)}
                          disabled={busyId === `ai-${p.id}`}
                          className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold flex items-center gap-1"
                        >
                          <Brain className="w-3.5 h-3.5" />
                          AI Allocate
                        </button>
                      )}
                      {p.status === 'admitted' && hasPermission('transfer_patient') && (
                        <button
                          onClick={() => {
                            setTransferModalPatient(p);
                            const firstValid = rooms.find(
                              (r) =>
                                r.is_allocatable &&
                                r.available_beds > 0 &&
                                !['cleaning', 'maintenance'].includes(r.status) &&
                                r.id !== p.assigned_room_id
                            );
                            setTargetRoomId(firstValid ? String(firstValid.id) : '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Transfer
                        </button>
                      )}
                      {p.status === 'admitted' && hasPermission('discharge_patient') && (
                        <button
                          onClick={() => handleDischarge(p)}
                          disabled={busyId === p.id}
                          className="px-2.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 flex items-center gap-1"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Discharge
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No matching patients found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Modal */}
      {transferModalPatient && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferSubmit}
            className="glass-panel rounded-2xl p-5 w-full max-w-md border border-cyan-500/30 space-y-4"
          >
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
              Transfer Patient: {transferModalPatient.name}
            </h3>
            <div className="text-xs text-slate-400">
              Current Room: Floor {transferModalPatient.assigned_floor} • Room{' '}
              {transferModalPatient.assigned_room_number}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Destination Room (Live Free Beds Only)
              </label>
              <select
                value={targetRoomId}
                onChange={(e) => setTargetRoomId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              >
                {availableRoomsForTransfer.map((r) => (
                  <option key={r.id} value={r.id}>
                    Floor {r.floor_number} • Room {r.room_number} ({r.department}) — {r.available_beds}{' '}
                    free
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferModalPatient(null)}
                className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === transferModalPatient.id || !targetRoomId}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs"
              >
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
