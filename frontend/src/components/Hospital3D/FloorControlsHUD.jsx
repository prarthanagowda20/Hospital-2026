import React from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Layers,
  RotateCcw,
  Maximize2,
  Info,
} from 'lucide-react';
import { useHospital } from '../../context/HospitalContext';

const LEGEND_ITEMS = [
  { key: 'available', label: 'Available', color: '#10b981' },
  { key: 'occupied', label: 'Occupied', color: '#ef4444' },
  { key: 'reserved', label: 'Reserved', color: '#eab308' },
  { key: 'cleaning', label: 'Cleaning / Maint.', color: '#3b82f6' },
  { key: 'isolation', label: 'Isolation', color: '#a855f7' },
];

export default function FloorControlsHUD() {
  const {
    floors,
    stats,
    selectedFloor,
    visibleFloors,
    toggleFloorVisibility,
    showAllFloors,
    focusOnFloor,
    explodedView,
    setExplodedView,
  } = useHospital();

  const statusCounts = stats?.room_status_counts || {};

  return (
    <>
      {/* Top Bar: Floor Selection Buttons + View Modes */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl p-1.5 flex flex-wrap items-center gap-1.5 pointer-events-auto shadow-lg">
          <button
            onClick={showAllFloors}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              selectedFloor === null
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            All 5 Floors
          </button>

          {[1, 2, 3, 4, 5].map((num) => (
            <button
              key={num}
              onClick={() => focusOnFloor(num)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedFloor === num
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Floor {num}
            </button>
          ))}
        </div>

        <div className="glass-panel rounded-xl p-1.5 flex items-center gap-1.5 pointer-events-auto shadow-lg">
          <button
            onClick={() => setExplodedView(!explodedView)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              explodedView
                ? 'bg-violet-500/90 text-white shadow-md shadow-violet-500/30'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
            title="Expand spacing between floors"
          >
            <Layers className="w-3.5 h-3.5" />
            {explodedView ? 'Compact View' : 'Exploded View'}
          </button>
          <button
            onClick={showAllFloors}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-1 transition"
            title="Reset 3D Camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Left Panel: Show / Hide Individual Floors */}
      <div className="hidden md:flex flex-col gap-1.5 absolute left-3 top-16 glass-panel rounded-xl p-2.5 w-52 pointer-events-auto shadow-lg">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 flex items-center justify-between mb-1">
          <span>Floor Visibility</span>
          <Maximize2 className="w-3 h-3 opacity-70" />
        </div>
        {[5, 4, 3, 2, 1].map((num) => {
          const f = floors.find((fl) => fl.floor_number === num);
          const isVis = !!visibleFloors[num];
          return (
            <div
              key={num}
              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition ${
                selectedFloor === num
                  ? 'bg-cyan-500/20 border border-cyan-500/40'
                  : 'bg-slate-900/60 hover:bg-slate-800/80'
              }`}
            >
              <button
                onClick={() => focusOnFloor(num)}
                className="flex-1 text-left truncate"
                title={f?.subtitle}
              >
                <span className="font-bold text-slate-100">F{num}</span>
                <span className="text-slate-400 ml-1.5 text-[11px]">
                  {f ? f.name.replace(/^Floor \d+ — /, '') : `Floor ${num}`}
                </span>
              </button>
              <button
                onClick={() => toggleFloorVisibility(num)}
                className={`p-1 rounded hover:bg-slate-700/70 transition ${
                  isVis ? 'text-cyan-400' : 'text-slate-600'
                }`}
                title={isVis ? `Hide Floor ${num}` : `Show Floor ${num}`}
              >
                {isVis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>

      {/* Bottom Bar: Interactive Controls Tip & Room Color Legend */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-2 text-[11px] text-slate-300 flex items-center gap-2 pointer-events-auto">
          <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Drag to rotate • Scroll to zoom • Right-drag to pan • Click any room to inspect</span>
        </div>

        <div className="glass-panel rounded-xl px-3 py-2 flex flex-wrap items-center gap-3 pointer-events-auto">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.key} className="flex items-center gap-1.5 text-xs">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: item.color, boxShadow: `0 0 8px ${item.color}` }}
              />
              <span className="text-slate-200 font-medium">{item.label}</span>
              <span className="font-mono text-[11px] text-slate-400">
                ({statusCounts[item.key] ?? 0})
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
