import React, { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Text } from '@react-three/drei';
import * as THREE from 'three';

export const STATUS_COLORS = {
  available: '#10b981', // Green
  occupied: '#ef4444', // Red
  reserved: '#eab308', // Yellow
  cleaning: '#3b82f6', // Blue
  maintenance: '#3b82f6', // Blue
  isolation: '#a855f7', // Purple
};

function HospitalBedMesh({ position, bed }) {
  const bedColor = bed.is_occupied
    ? '#ef4444'
    : bed.is_reserved
    ? '#eab308'
    : '#10b981';

  return (
    <group position={position}>
      {/* Bed frame */}
      <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.16, 1.75]} />
        <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Mattress */}
      <mesh position={[0, 0.32, 0]} castShadow>
        <boxGeometry args={[0.82, 0.14, 1.64]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      {/* Blanket / Status Blanket */}
      <mesh position={[0, 0.35, 0.24]} castShadow>
        <boxGeometry args={[0.84, 0.12, 1.05]} />
        <meshStandardMaterial
          color={bedColor}
          emissive={bedColor}
          emissiveIntensity={0.28}
          roughness={0.55}
        />
      </mesh>
      {/* Pillow */}
      <mesh position={[0, 0.42, -0.58]}>
        <boxGeometry args={[0.58, 0.1, 0.32]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </mesh>
      {/* Headboard */}
      <mesh position={[0, 0.48, -0.84]}>
        <boxGeometry args={[0.9, 0.55, 0.08]} />
        <meshStandardMaterial color="#475569" metalness={0.3} roughness={0.5} />
      </mesh>
      {/* Bedside monitor */}
      <mesh position={[0.56, 0.65, -0.6]}>
        <boxGeometry args={[0.24, 0.22, 0.08]} />
        <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

function OperationTheatreProps() {
  return (
    <group>
      {/* Surgical Table */}
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[1.0, 0.18, 2.2]} />
        <meshStandardMaterial color="#0284c7" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.24, 0.35, 0.44, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Overhead Surgical Lamp Ring */}
      <mesh position={[0, 2.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.55, 0.09, 12, 24]} />
        <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={0.9} />
      </mesh>
      {/* Anesthesia Machine */}
      <mesh position={[-1.4, 0.65, -0.7]}>
        <boxGeometry args={[0.65, 1.1, 0.6]} />
        <meshStandardMaterial color="#475569" metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  );
}

function DiagnosticScannerProps() {
  return (
    <group>
      {/* CT / MRI Gantry Ring */}
      <mesh position={[0, 1.05, -0.6]} castShadow>
        <torusGeometry args={[0.92, 0.28, 16, 32]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.25} roughness={0.35} />
      </mesh>
      {/* Patient Sliding Table */}
      <mesh position={[0, 0.48, 0.4]}>
        <boxGeometry args={[0.75, 0.16, 2.1]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.2} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.24, 0.4]}>
        <boxGeometry args={[0.5, 0.44, 1.4]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
    </group>
  );
}

function ReceptionDeskProps() {
  return (
    <group>
      {/* Main Reception Desk */}
      <mesh position={[0, 0.52, 0.6]} castShadow>
        <boxGeometry args={[3.6, 0.95, 0.7]} />
        <meshStandardMaterial color="#0f172a" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.02, 0.6]}>
        <boxGeometry args={[3.7, 0.08, 0.82]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.4} />
      </mesh>
      {/* Waiting chairs */}
      {[-1.4, -0.5, 0.5, 1.4].map((x, i) => (
        <mesh key={i} position={[x, 0.25, -1.6]}>
          <boxGeometry args={[0.52, 0.42, 0.52]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}
    </group>
  );
}

export default function RoomMesh({
  room,
  isSelected,
  isHighlighted,
  showDetailedLabel,
  onSelect,
}) {
  const [hovered, setHovered] = useState(false);
  const pulseRef = useRef();

  const color = STATUS_COLORS[room.status] || '#10b981';
  const wallHeight = 2.65;
  const wallThickness = 0.14;
  const w = room.width;
  const d = room.depth;

  useFrame(({ clock }) => {
    if (pulseRef.current) {
      const t = clock.getElapsedTime();
      const s = 1 + Math.sin(t * 4) * 0.03;
      pulseRef.current.scale.set(s, 1, s);
    }
  });

  // Compute bed grid layout inside room
  const bedPositions = useMemo(() => {
    const beds = room.beds || [];
    const count = beds.length;
    if (count === 0) return [];
    const cols = count <= 2 ? count : Math.min(4, count);
    const spacingX = Math.min(2.0, (w - 1.2) / Math.max(1, cols));
    const startX = -((cols - 1) * spacingX) / 2;
    return beds.map((bed, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const zOffset = count > cols ? (row === 0 ? -1.4 : 1.4) : 0;
      return {
        bed,
        pos: [startX + col * spacingX, 0, zOffset],
      };
    });
  }, [room.beds, w]);

  const showLabel = showDetailedLabel || hovered || isSelected || isHighlighted;

  return (
    <group
      position={[room.pos_x, 0, room.pos_z]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(room);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Room Floor Pad with Status Tint */}
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[w - 0.1, 0.08, d - 0.1]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered || isSelected ? 0.45 : isHighlighted ? 0.55 : 0.18}
          transparent
          opacity={hovered || isSelected ? 0.52 : 0.34}
          roughness={0.5}
        />
      </mesh>

      {/* Outer Glass Walls */}
      {/* Back / Outer Wall */}
      <mesh
        position={[0, wallHeight / 2, room.wing === 'north' ? -d / 2 : d / 2]}
        castShadow
      >
        <boxGeometry args={[w, wallHeight, wallThickness]} />
        <meshPhysicalMaterial
          color={hovered || isSelected ? '#bae6fd' : '#94a3b8'}
          transparent
          opacity={0.28}
          roughness={0.15}
          metalness={0.1}
        />
      </mesh>

      {/* Corridor-facing Wall with Door Opening */}
      <group position={[0, wallHeight / 2, room.wing === 'north' ? d / 2 : -d / 2]}>
        <mesh position={[-(w * 0.28), 0, 0]}>
          <boxGeometry args={[w * 0.42, wallHeight, wallThickness]} />
          <meshPhysicalMaterial color={color} transparent opacity={0.28} roughness={0.2} />
        </mesh>
        <mesh position={[w * 0.28, 0, 0]}>
          <boxGeometry args={[w * 0.42, wallHeight, wallThickness]} />
          <meshPhysicalMaterial color={color} transparent opacity={0.28} roughness={0.2} />
        </mesh>
      </group>

      {/* Left Wall */}
      <mesh position={[-w / 2, wallHeight / 2, 0]}>
        <boxGeometry args={[wallThickness, wallHeight, d]} />
        <meshPhysicalMaterial color="#64748b" transparent opacity={0.24} roughness={0.2} />
      </mesh>

      {/* Right Wall */}
      <mesh position={[w / 2, wallHeight / 2, 0]}>
        <boxGeometry args={[wallThickness, wallHeight, d]} />
        <meshPhysicalMaterial color="#64748b" transparent opacity={0.24} roughness={0.2} />
      </mesh>

      {/* Glowing Top Perimeter Frame */}
      <mesh position={[0, wallHeight + 0.04, -d / 2]}>
        <boxGeometry args={[w, 0.08, 0.14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.85} />
      </mesh>
      <mesh position={[0, wallHeight + 0.04, d / 2]}>
        <boxGeometry args={[w, 0.08, 0.14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.85} />
      </mesh>

      {/* Selection / AI Allocation Pulse Halo */}
      {(isSelected || isHighlighted || hovered) && (
        <mesh ref={pulseRef} position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[Math.min(w, d) * 0.42, Math.min(w, d) * 0.48, 32]} />
          <meshBasicMaterial
            color={isHighlighted ? '#22d3ee' : '#ffffff'}
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Interior Furniture & Equipment */}
      {room.room_type === 'ot' && <OperationTheatreProps />}
      {room.room_type === 'diagnostic' && <DiagnosticScannerProps />}
      {(room.room_type === 'reception' || room.room_type === 'support') && <ReceptionDeskProps />}
      {room.room_type !== 'ot' &&
        room.room_type !== 'diagnostic' &&
        bedPositions.map(({ bed, pos }) => (
          <HospitalBedMesh key={bed.id} position={pos} bed={bed} />
        ))}

      {/* Crisp 3D Room Number etched on floor */}
      <Text
        position={[0, 0.12, room.wing === 'north' ? d / 2 - 0.6 : -d / 2 + 0.6]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.55}
        color="#f8fafc"
        anchorX="center"
        anchorY="middle"
      >
        {room.room_number}
      </Text>

      {/* Interactive Floating HTML Label */}
      {showLabel && (
        <Html
          position={[0, wallHeight + 0.75, 0]}
          center
          distanceFactor={26}
          zIndexRange={[10, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className={`px-2.5 py-1.5 rounded-lg border text-left shadow-xl backdrop-blur-md transition-all min-w-[132px] ${
              isHighlighted || isSelected
                ? 'bg-slate-900/95 border-cyan-400 ring-2 ring-cyan-400/50'
                : 'bg-slate-950/88 border-slate-700/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-white">
                RM {room.room_number}
              </span>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
              />
            </div>
            <div className="text-[10px] text-cyan-300 font-medium truncate max-w-[140px]">
              {room.department}
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5 flex items-center justify-between gap-1">
              <span className="capitalize">{room.status}</span>
              {room.total_beds > 0 ? (
                <span className="font-mono text-emerald-300">
                  {room.available_beds}/{room.total_beds} free
                </span>
              ) : (
                <span className="text-slate-400">Hub</span>
              )}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
