import React, { useState } from 'react';
import {
  X,
  BedDouble,
  Wrench,
  Sparkles,
  UserCheck,
  LogOut,
  ArrowRightLeft,
  ShieldAlert,
  Cpu,
  CheckCircle2,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const STATUS_BADGES = {
  available: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  occupied: 'bg-red-500/20 text-red-300 border-red-500/40',
  reserved: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  cleaning: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  maintenance: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  isolation: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
};

export default function RoomInspectorModal({ onQuickRegisterForRoom }) {
  const { selectedRoom, setSelectedRoomId, rooms, refreshAll, addToast } = useHospital();
  const { hasPermission } = useAuth();
  const [busy, setBusy] = useState(false);
  const [transferPatientId, setTransferPatientId] = useState(null);
  const [transferTargetId, setTransferTargetId] = useState('');

  if (!selectedRoom) return null;

  const badgeStyle = STATUS_BADGES[selectedRoom.status] || STATUS_BADGES.available;
  const availableTargetRooms = rooms.filter(
    (r) =>
      r.id !== selectedRoom.id &&
      r.is_allocatable &&
      r.available_beds > 0 &&
      !['cleaning', 'maintenance'].includes(r.status)
  );

  const handleConfirmCleaning = async () => {
    setBusy(true);
    try {
      await api.confirmCleaning(selectedRoom.id);
      await refreshAll();
      addToast({ title: 'Room Ready', message: `Room ${selectedRoom.room_number} marked clean & available.`, severity: 'success' });
    } catch (err) {
      addToast({ title: 'Error', message: err.message, severity: 'critical' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    setBusy(true);
    try {
      await api.updateRoomStatus(selectedRoom.id, newStatus);
      await refreshAll();
    } catch (err) {
      addToast({ title: 'Cannot Update Status', message: err.message, severity: 'critical' });
    } finally {
      setBusy(false);
    }
  };

  const handleDischarge = async (patientId, patientName) => {
    setBusy(true);
    try {
      await api.dischargePatient(patientId, `Discharged from Room ${selectedRoom.room_number}`, true);
      await refreshAll();
      addToast({
        title: 'Patient Discharged',
        message: `${patientName} discharged. Room bed freed & cleaning initiated.`,
        severity: 'info',
      });
    } catch (err) {
      addToast({ title: 'Discharge Failed', message: err.message, severity: 'critical' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async () => {
    if (!transferPatientId || !transferTargetId) return;
    setBusy(true);
    try {
      await api.transferPatient(transferPatientId, Number(transferTargetId), 'Staff room transfer via 3D Inspector');
      setTransferPatientId(null);
      setTransferTargetId('');
      await refreshAll();
    } catch (err) {
      addToast({ title: 'Transfer Failed', message: err.message, severity: 'critical' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-y-4 right-4 z-40 w-[92vw] max-w-md glass-panel rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-cyan-500/30">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-start justify-between gap-3 bg-slate-900/80">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">
              FLOOR {selectedRoom.floor_number}
            </span>
            <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold capitalize ${badgeStyle}`}>
              {selectedRoom.status}
            </span>
            {selectedRoom.is_isolation && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/25 text-purple-300 border border-purple-500/40 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" /> Isolation
              </span>
            )}
          </div>
          <h3 className="text-lg font-bold text-white mt-1.5">
            Room {selectedRoom.room_number} — {selectedRoom.name}
          </h3>
          <p className="text-xs text-cyan-300">{selectedRoom.department}</p>
        </div>

        <button
          onClick={() => setSelectedRoomId(null)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Capacity Summary */}
        <div className="grid grid-cols-3 gap-2">
          <div className="glass-card rounded-xl p-2.5 text-center">
            <div className="text-[11px] text-slate-400">Total Beds</div>
            <div className="text-lg font-bold text-white font-mono">{selectedRoom.total_beds}</div>
          </div>
          <div className="glass-card rounded-xl p-2.5 text-center">
            <div className="text-[11px] text-slate-400">Occupied</div>
            <div className="text-lg font-bold text-red-400 font-mono">{selectedRoom.occupied_beds}</div>
          </div>
          <div className="glass-card rounded-xl p-2.5 text-center">
            <div className="text-[11px] text-slate-400">Available</div>
            <div className="text-lg font-bold text-emerald-400 font-mono">{selectedRoom.available_beds}</div>
          </div>
        </div>

        {/* Equipment */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            Medical Equipment
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(selectedRoom.equipment || []).map((eq, idx) => (
              <span
                key={idx}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-200"
              >
                {eq}
              </span>
            ))}
          </div>
        </div>

        {/* Beds & Assigned Patients */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
            <BedDouble className="w-3.5 h-3.5 text-cyan-400" />
            Bed-by-Bed Occupancy
          </div>

          {selectedRoom.total_beds === 0 ? (
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
              Non-inpatient clinical/support hub ({selectedRoom.room_type.toUpperCase()}).
            </div>
          ) : (
            <div className="space-y-2">
              {selectedRoom.beds.map((bed) => (
                <div
                  key={bed.id}
                  className={`p-3 rounded-xl border ${
                    bed.is_occupied
                      ? 'bg-red-500/10 border-red-500/30'
                      : bed.is_reserved
                      ? 'bg-yellow-500/10 border-yellow-500/30'
                      : 'bg-emerald-500/10 border-emerald-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-white">{bed.bed_label}</span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        bed.is_occupied
                          ? 'bg-red-500/20 text-red-300'
                          : bed.is_reserved
                          ? 'bg-yellow-500/20 text-yellow-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {bed.is_occupied ? 'Occupied' : bed.is_reserved ? 'Reserved (Pending)' : 'Available'}
                    </span>
                  </div>

                  {bed.is_occupied && bed.patient_name && (
                    <div className="mt-2 pt-2 border-t border-slate-800/80">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                            {bed.patient_name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {bed.patient_code} • Priority: {bed.emergency_level?.toUpperCase()}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {hasPermission('transfer_patient') && (
                            <button
                              onClick={() => {
                                setTransferPatientId(bed.patient_id);
                                setTransferTargetId(availableTargetRooms[0]?.id?.toString() || '');
                              }}
                              disabled={busy || availableTargetRooms.length === 0}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 flex items-center gap-1 transition"
                              title="Transfer Patient"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              Transfer
                            </button>
                          )}
                          {hasPermission('discharge_patient') && (
                            <button
                              onClick={() => handleDischarge(bed.patient_id, bed.patient_name)}
                              disabled={busy}
                              className="px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-xs text-red-300 flex items-center gap-1 transition"
                              title="Discharge Patient"
                            >
                              <LogOut className="w-3 h-3" />
                              Discharge
                            </button>
                          )}
                        </div>
                      </div>

                      {transferPatientId === bed.patient_id && (
                        <div className="mt-2.5 p-2.5 rounded-lg bg-slate-950/90 border border-cyan-500/30 space-y-2">
                          <label className="block text-[11px] text-cyan-300 font-semibold">
                            Select Destination Room:
                          </label>
                          <select
                            value={transferTargetId}
                            onChange={(e) => setTransferTargetId(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                          >
                            {availableTargetRooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                F{r.floor_number} • Rm {r.room_number} ({r.department}) — {r.available_beds} free
                              </option>
                            ))}
                          </select>
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setTransferPatientId(null)}
                              className="px-2.5 py-1 rounded text-xs text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleTransfer}
                              disabled={busy}
                              className="px-3 py-1 rounded bg-cyan-500 text-slate-950 font-semibold text-xs"
                            >
                              Confirm Transfer
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-slate-800 bg-slate-900/80 space-y-2">
        {(selectedRoom.status === 'cleaning' || selectedRoom.status === 'maintenance') &&
          hasPermission('confirm_cleaning') && (
            <button
              onClick={handleConfirmCleaning}
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirm Cleaning Complete (Make Available)
            </button>
          )}

        <div className="flex flex-wrap gap-2">
          {selectedRoom.is_allocatable &&
            selectedRoom.available_beds > 0 &&
            !['cleaning', 'maintenance'].includes(selectedRoom.status) &&
            hasPermission('register_patient') && (
              <button
                onClick={() => onQuickRegisterForRoom?.(selectedRoom)}
                className="flex-1 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Admit / AI Triage
              </button>
            )}

          {hasPermission('manage_rooms') && selectedRoom.occupied_beds === 0 && selectedRoom.is_allocatable && (
            <>
              {selectedRoom.status !== 'cleaning' && (
                <button
                  onClick={() => handleStatusChange('cleaning')}
                  disabled={busy}
                  className="py-2 px-3 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-300 text-xs font-semibold transition"
                >
                  Set Cleaning
                </button>
              )}
              {selectedRoom.status !== 'maintenance' && (
                <button
                  onClick={() => handleStatusChange('maintenance')}
                  disabled={busy}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold flex items-center gap-1 transition"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Maintenance
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
