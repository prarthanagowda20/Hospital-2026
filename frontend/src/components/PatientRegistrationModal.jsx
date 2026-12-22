import React, { useState } from 'react';
import {
  X,
  Brain,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ShieldAlert,
  MapPin,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useHospital } from '../context/HospitalContext';

const PRESET_CASES = [
  {
    label: 'Critical Sepsis (ICU)',
    name: 'Arjun Nair',
    age: 64,
    gender: 'Male',
    medical_condition: 'Septic Shock & Respiratory Failure',
    symptoms: 'Ventilator support needed, low BP, acute respiratory distress',
    emergency_level: 'critical',
    requires_isolation: false,
  },
  {
    label: 'Infectious Isolation',
    name: 'Nadia Hassan',
    age: 31,
    gender: 'Female',
    medical_condition: 'Suspected Tuberculosis / Airborne',
    symptoms: 'Persistent cough, fever, airborne infectious containment required',
    emergency_level: 'high',
    requires_isolation: true,
  },
  {
    label: 'Emergency Surgery',
    name: 'Kabir Verma',
    age: 27,
    gender: 'Male',
    medical_condition: 'Acute Appendicitis Surgery',
    symptoms: 'Severe abdominal pain, requires urgent surgical operation theatre',
    emergency_level: 'high',
    requires_isolation: false,
  },
  {
    label: 'Cardiology Care',
    name: 'Grace Walker',
    age: 59,
    gender: 'Female',
    medical_condition: 'Cardiac Arrhythmia & Angina',
    symptoms: 'Chest discomfort, irregular heart rate, cardiac telemetry monitoring',
    emergency_level: 'moderate',
    requires_isolation: false,
  },
];

export default function PatientRegistrationModal({ isOpen, onClose }) {
  const { hasPermission } = useAuth();
  const { refreshAll, focusOnRoom, addToast } = useHospital();

  const [form, setForm] = useState({
    name: '',
    age: 42,
    gender: 'Female',
    medical_condition: '',
    symptoms: '',
    emergency_level: 'moderate',
    requires_isolation: false,
    notes: '',
  });

  const [aiResult, setAiResult] = useState(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const canApproveDirectly = hasPermission('approve_allocation');

  const applyPreset = (p) => {
    setForm({
      name: p.name,
      age: p.age,
      gender: p.gender,
      medical_condition: p.medical_condition,
      symptoms: p.symptoms,
      emergency_level: p.emergency_level,
      requires_isolation: p.requires_isolation,
      notes: '',
    });
    setAiResult(null);
    setSelectedCandidateId(null);
    setError('');
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError('');
    setAnalyzing(true);
    try {
      const res = await api.aiSuggestRoom({
        name: form.name,
        age: Number(form.age),
        gender: form.gender,
        medical_condition: form.medical_condition,
        symptoms: form.symptoms,
        emergency_level: form.emergency_level,
        requires_isolation: form.requires_isolation,
      });
      setAiResult(res);
      setSelectedCandidateId(res.recommended_room?.room_id || null);
    } catch (err) {
      setError(err.message || 'AI Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmitAllocation = async (approveNow) => {
    if (!aiResult || !selectedCandidateId) return;
    setError('');
    setSubmitting(true);
    try {
      // 1. Register patient in database
      const patient = await api.registerPatient({
        name: form.name,
        age: Number(form.age),
        gender: form.gender,
        medical_condition: form.medical_condition,
        symptoms: form.symptoms,
        emergency_level: form.emergency_level,
        requires_isolation: form.requires_isolation || aiResult.inferred_isolation,
        notes: form.notes,
      });

      // 2. Create allocation request (and approve if Doctor/Admin chose immediate approval)
      const chosenRoom =
        [aiResult.recommended_room, ...(aiResult.alternatives || [])]
          .filter(Boolean)
          .find((r) => r.room_id === selectedCandidateId) || aiResult.recommended_room;

      const alloc = await api.createAllocationRequest({
        patient_id: patient.id,
        suggested_room_id: aiResult.recommended_room?.room_id,
        selected_room_id: selectedCandidateId,
        ai_score: chosenRoom?.score || 0,
        ai_reasoning: chosenRoom?.reasons || [],
        alternatives: aiResult.alternatives || [],
        auto_approve: approveNow && canApproveDirectly,
        review_notes: approveNow ? 'Approved during AI Triage intake' : 'Submitted for medical staff approval',
      });

      await refreshAll();

      // Visually fly 3D camera to the allocated/reserved room!
      if (alloc.selected_room_id) {
        setTimeout(() => {
          focusOnRoom(alloc.selected_room_id, false);
        }, 250);
      }

      addToast({
        title: approveNow ? 'Patient Admitted & Room Allocated' : 'Pending Staff Approval',
        message: approveNow
          ? `${patient.name} allocated to Room ${chosenRoom?.room_number} (Floor ${chosenRoom?.floor_number}).`
          : `${patient.name} registered; Room ${chosenRoom?.room_number} reserved awaiting Doctor/Admin approval.`,
        severity: approveNow ? 'success' : 'warning',
      });

      onClose();
    } catch (err) {
      setError(err.message || 'Allocation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const allCandidates = aiResult
    ? [aiResult.recommended_room, ...(aiResult.alternatives || [])].filter(Boolean)
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel rounded-2xl w-full max-w-4xl border border-cyan-500/30 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-slate-950">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                AI Patient Registration & Room Allocation
              </h2>
              <p className="text-xs text-slate-400">
                Intelligent clinical triage with 3D spatial allocation & staff approval gate
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid md:grid-cols-2 gap-6 max-h-[82vh] overflow-y-auto">
          {/* Left: Patient Intake Form */}
          <form onSubmit={handleAnalyze} className="space-y-3.5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 mb-2">
                Quick Demo Patient Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_CASES.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800/90 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-500/50 text-slate-200 transition"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">Patient Full Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Arjun Nair"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Age</label>
                <input
                  type="number"
                  min={0}
                  max={130}
                  required
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                >
                  <option>Female</option>
                  <option>Male</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Emergency Priority</label>
                <select
                  value={form.emergency_level}
                  onChange={(e) => setForm({ ...form, emergency_level: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                >
                  <option value="low">Low (Routine / OPD)</option>
                  <option value="moderate">Moderate (Inpatient)</option>
                  <option value="high">High (Urgent / Trauma)</option>
                  <option value="critical">Critical (ICU / Life-Threat)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Primary Medical Condition
              </label>
              <input
                type="text"
                required
                value={form.medical_condition}
                onChange={(e) => setForm({ ...form, medical_condition: e.target.value })}
                placeholder="e.g., Acute Cardiac Arrest, Appendicitis, Pneumonia..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Clinical Symptoms & Equipment Needs
              </label>
              <textarea
                rows={3}
                required
                value={form.symptoms}
                onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
                placeholder="Describe symptoms (e.g., high fever, contagious cough, chest pain, ventilator required)..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requires_isolation}
                onChange={(e) => setForm({ ...form, requires_isolation: e.target.checked })}
                className="rounded accent-purple-500 w-4 h-4"
              />
              <span className="text-xs text-purple-200 font-medium flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
                Requires Negative-Pressure Isolation Room
              </span>
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={analyzing}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition"
            >
              <Sparkles className="w-4 h-4" />
              {analyzing ? 'Running AI Triage Engine...' : 'Run AI Room Allocation Analysis'}
            </button>
          </form>

          {/* Right: AI Recommendation & Staff Approval */}
          <div className="flex flex-col justify-between bg-slate-900/60 rounded-2xl border border-slate-800 p-4">
            {!aiResult ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <Brain className="w-12 h-12 text-cyan-500/40 mb-3" />
                <div className="text-sm font-semibold text-slate-200">AI Allocation Engine Ready</div>
                <p className="text-xs mt-1.5 max-w-xs">
                  Fill patient details and click &ldquo;Run AI Room Allocation Analysis&rdquo; to compute
                  the optimal floor, department, bed, and alternatives.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* Clinical Summary */}
                <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30">
                  <div className="flex items-center justify-between text-[11px] font-mono text-cyan-300 mb-1">
                    <span>{aiResult.model_version}</span>
                    <span>TARGET: FLOOR {aiResult.target_floor}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{aiResult.clinical_summary}</p>
                </div>

                {/* Shortage / Fallback Alert */}
                {aiResult.alert_message && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{aiResult.alert_message}</span>
                  </div>
                )}

                {/* Recommended + Alternative Room Cards */}
                {!aiResult.no_suitable_room && (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Select AI Recommended or Alternative Room
                    </div>
                    {allCandidates.map((cand, idx) => {
                      const isChosen = selectedCandidateId === cand.room_id;
                      return (
                        <button
                          key={cand.room_id}
                          type="button"
                          onClick={() => setSelectedCandidateId(cand.room_id)}
                          className={`w-full text-left p-3 rounded-xl border transition ${
                            isChosen
                              ? 'bg-cyan-500/15 border-cyan-400 ring-1 ring-cyan-400/50'
                              : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  idx === 0
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-700 text-slate-300'
                                }`}
                              >
                                {idx === 0 ? 'AI BEST MATCH' : `ALT #${idx}`}
                              </span>
                              <span className="font-bold text-sm text-white">
                                Room {cand.room_number}
                              </span>
                              <span className="text-xs text-cyan-300">Floor {cand.floor_number}</span>
                            </div>
                            <span className="font-mono text-xs font-bold text-emerald-300">
                              {cand.confidence}% match
                            </span>
                          </div>

                          <div className="text-xs text-slate-300 mt-1 flex items-center justify-between">
                            <span>{cand.department}</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {cand.available_beds}/{cand.total_beds} beds free
                            </span>
                          </div>

                          {isChosen && cand.reasons?.length > 0 && (
                            <ul className="mt-2 pt-2 border-t border-slate-800 space-y-1">
                              {cand.reasons.slice(0, 3).map((r, i) => (
                                <li key={i} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                                  <span>{r}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Staff Approval Action Buttons */}
                {!aiResult.no_suitable_room && (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    {canApproveDirectly ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={submitting || !selectedCandidateId}
                          onClick={() => handleSubmitAllocation(false)}
                          className="py-2.5 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          Queue for Review
                        </button>
                        <button
                          type="button"
                          disabled={submitting || !selectedCandidateId}
                          onClick={() => handleSubmitAllocation(true)}
                          className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          Approve & Allocate in 3D
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting || !selectedCandidateId}
                        onClick={() => handleSubmitAllocation(false)}
                        className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition"
                      >
                        <ArrowRight className="w-4 h-4" />
                        Submit Request for Doctor/Admin Approval
                      </button>
                    )}
                    <p className="text-[11px] text-slate-400 text-center">
                      Medical staff approval is enforced before confirming bed occupancy.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
