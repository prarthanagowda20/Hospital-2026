import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import RoomMesh from './RoomMesh';

function ElevatorShaft({ position, floorNumber }) {
  const carRef = useRef();
  useFrame(({ clock }) => {
    if (carRef.current) {
      const t = clock.getElapsedTime();
      carRef.current.position.y = 1.2 + Math.sin(t * 1.1 + floorNumber) * 0.65;
    }
  });

  return (
    <group position={position}>
      {/* Glass shaft frame */}
      <mesh position={[0, 1.4, 0]}>
        <boxGeometry args={[2.2, 2.8, 2.2]} />
        <meshPhysicalMaterial color="#38bdf8" transparent opacity={0.18} roughness={0.1} />
      </mesh>
      {/* Moving illuminated elevator car */}
      <mesh ref={carRef} position={[0, 1.2, 0]}>
        <boxGeometry args={[1.6, 1.1, 1.6]} />
        <meshStandardMaterial color="#0284c7" emissive="#38bdf8" emissiveIntensity={0.45} />
      </mesh>
      <Text position={[0, 3.05, 1.15]} fontSize={0.32} color="#7dd3fc" anchorX="center">
        ELEVATOR
      </Text>
    </group>
  );
}

function StaircaseCore({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.35, 0]}>
        <boxGeometry args={[2.4, 2.7, 2.4]} />
        <meshPhysicalMaterial color="#64748b" transparent opacity={0.18} />
      </mesh>
      {/* Individual stair treads */}
      {[0, 1, 2, 3, 4, 5, 6].map((step) => (
        <mesh key={step} position={[-0.75 + step * 0.25, 0.2 + step * 0.34, 0]}>
          <boxGeometry args={[0.32, 0.12, 1.7]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
        </mesh>
      ))}
      <Text position={[0, 3.05, 1.25]} fontSize={0.32} color="#cbd5e1" anchorX="center">
        STAIRS
      </Text>
    </group>
  );
}

export default function FloorUnit({
  floor,
  rooms,
  visible,
  explodedView,
  isIsolated,
  selectedRoomId,
  highlightedRoomId,
  onSelectRoom,
}) {
  const groupRef = useRef();
  const spacing = explodedView ? 7.6 : 5.2;
  const targetY = (floor.floor_number - 1) * spacing;

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.position.y += (targetY - groupRef.current.position.y) * Math.min(1, delta * 6);
  });

  if (!visible) return null;

  return (
    <group ref={groupRef} position={[0, targetY, 0]}>
      {/* Main Structural Floor Slab */}
      <mesh position={[0, -0.15, 0]} receiveShadow castShadow>
        <boxGeometry args={[37.5, 0.3, 21.5]} />
        <meshStandardMaterial color="#0f172a" metalness={0.35} roughness={0.65} />
      </mesh>

      {/* Floor Accent Perimeter Band */}
      <mesh position={[0, -0.15, 10.78]}>
        <boxGeometry args={[37.6, 0.22, 0.08]} />
        <meshStandardMaterial
          color={floor.theme_color || '#0ea5e9'}
          emissive={floor.theme_color || '#0ea5e9'}
          emissiveIntensity={0.65}
        />
      </mesh>

      {/* Central Corridor Flooring */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[35.5, 0.04, 4.1]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.2} />
      </mesh>

      {/* Corridor Glowing Guide Strips */}
      <mesh position={[0, 0.05, -1.7]}>
        <boxGeometry args={[33, 0.02, 0.08]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.05, 1.7]}>
        <boxGeometry args={[33, 0.02, 0.08]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.5} />
      </mesh>

      {/* West Core: Elevators & Staircase */}
      <ElevatorShaft position={[-16.4, 0, -4.5]} floorNumber={floor.floor_number} />
      <StaircaseCore position={[-16.4, 0, 4.5]} />

      {/* East Core: Service Elevator & Fire Escape Stairs */}
      <ElevatorShaft position={[16.4, 0, -4.5]} floorNumber={floor.floor_number} />
      <StaircaseCore position={[16.4, 0, 4.5]} />

      {/* Structural Corner Columns */}
      {[
        [-18.3, -10.3],
        [18.3, -10.3],
        [-18.3, 10.3],
        [18.3, 10.3],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 1.4, cz]} castShadow>
          <boxGeometry args={[0.45, 3.0, 0.45]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}

      {/* Floor Signage on Front Edge */}
      <Text
        position={[-14.5, 0.45, 10.9]}
        fontSize={0.68}
        color="#f8fafc"
        anchorX="left"
        anchorY="middle"
      >
        {`F${floor.floor_number} • ${floor.name.replace(/^Floor \d+ — /, '')}`}
      </Text>

      {/* Render All Rooms on This Floor */}
      {rooms.map((room) => (
        <RoomMesh
          key={room.id}
          room={room}
          isSelected={selectedRoomId === room.id}
          isHighlighted={highlightedRoomId === room.id}
          showDetailedLabel={isIsolated}
          onSelect={onSelectRoom}
        />
      ))}
    </group>
  );
}
