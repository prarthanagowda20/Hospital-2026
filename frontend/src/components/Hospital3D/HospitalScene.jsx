import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Text, Grid } from '@react-three/drei';
import * as THREE from 'three';
import FloorUnit from './FloorUnit';
import FloorControlsHUD from './FloorControlsHUD';
import { useHospital } from '../../context/HospitalContext';

function CameraController({ focusTarget }) {
  const controlsRef = useRef();
  const { camera } = useThree();
  const animRef = useRef({
    active: false,
    pos: new THREE.Vector3(28, 25, 34),
    target: new THREE.Vector3(0, 10, 0),
  });

  useEffect(() => {
    if (focusTarget) {
      animRef.current = {
        active: true,
        pos: new THREE.Vector3(...focusTarget.position),
        target: new THREE.Vector3(...focusTarget.target),
      };
    }
  }, [focusTarget]);

  useFrame((_, delta) => {
    if (!animRef.current.active || !controlsRef.current) return;
    const step = Math.min(1, delta * 4.5);
    camera.position.lerp(animRef.current.pos, step);
    controlsRef.current.target.lerp(animRef.current.target, step);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(animRef.current.pos) < 0.12 &&
      controlsRef.current.target.distanceTo(animRef.current.target) < 0.12
    ) {
      animRef.current.active = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={10}
      maxDistance={85}
      maxPolarAngle={Math.PI / 2 - 0.03}
      onStart={() => {
        animRef.current.active = false;
      }}
    />
  );
}

function AmbulanceModel() {
  return (
    <group position={[-10.5, 0.35, 14.8]} rotation={[0, 0.15, 0]}>
      {/* Body */}
      <mesh position={[0, 0.75, 0]} castShadow>
        <boxGeometry args={[3.4, 1.35, 1.55]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      {/* Cab */}
      <mesh position={[1.95, 0.58, 0]} castShadow>
        <boxGeometry args={[1.1, 1.0, 1.48]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} />
      </mesh>
      {/* Red Emergency Stripe */}
      <mesh position={[0, 0.72, 0.79]}>
        <boxGeometry args={[3.35, 0.22, 0.02]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.3} />
      </mesh>
      {/* Siren Light Bar */}
      <mesh position={[1.7, 1.2, 0]}>
        <boxGeometry args={[0.35, 0.18, 0.9]} />
        <meshStandardMaterial color="#ef4444" emissive="#38bdf8" emissiveIntensity={1.2} />
      </mesh>
      {/* Wheels */}
      {[
        [-1.1, 0.15, 0.78],
        [-1.1, 0.15, -0.78],
        [1.7, 0.15, 0.78],
        [1.7, 0.15, -0.78],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.22, 16]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      ))}
    </group>
  );
}

function RooftopHelipad({ floor5Visible, explodedView }) {
  const roofRef = useRef();
  const spacing = explodedView ? 7.6 : 5.2;
  const targetY = 5 * spacing;

  useFrame((_, delta) => {
    if (roofRef.current) {
      roofRef.current.position.y += (targetY - roofRef.current.position.y) * Math.min(1, delta * 6);
    }
  });

  if (!floor5Visible) return null;

  return (
    <group ref={roofRef} position={[0, targetY, 0]}>
      {/* Roof Deck */}
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <boxGeometry args={[37.8, 0.28, 21.8]} />
        <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.6} />
      </mesh>
      {/* Helipad Circle */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.4, 3.85, 48]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.65} />
      </mesh>
      <Text
        position={[0, 0.1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={3.2}
        color="#fbbf24"
        anchorX="center"
        anchorY="middle"
      >
        H
      </Text>
      <Text position={[0, 0.7, 10.95]} fontSize={0.95} color="#38bdf8" anchorX="center">
        AEGISMED 3D SMART HOSPITAL
      </Text>
    </group>
  );
}

export default function HospitalScene() {
  const {
    floors,
    rooms,
    visibleFloors,
    selectedFloor,
    explodedView,
    selectedRoomId,
    highlightedRoomId,
    setSelectedRoomId,
    setHighlightedRoomId,
    cameraFocusTarget,
  } = useHospital();

  const handleSelectRoom = (room) => {
    setSelectedRoomId(room.id);
    setHighlightedRoomId(room.id);
  };

  return (
    <div className="relative w-full h-full bg-gradient-to-b from-slate-950 via-[#041024] to-slate-950 rounded-2xl overflow-hidden border border-cyan-500/20 shadow-2xl">
      <Canvas
        shadows
        camera={{ position: [28, 25, 34], fov: 44, near: 0.5, far: 250 }}
        onPointerMissed={() => {
          setSelectedRoomId(null);
        }}
      >
        <color attach="background" args={['#030917']} />
        <fog attach="fog" args={['#030917', 65, 145]} />

        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#7dd3fc', '#0f172a', 0.55]} />
        <directionalLight
          position={[32, 48, 28]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-left={-35}
          shadow-camera-right={35}
          shadow-camera-top={35}
          shadow-camera-bottom={-35}
        />
        <pointLight position={[-20, 18, -18]} intensity={0.5} color="#38bdf8" />

        {/* Campus Ground & Futuristic Grid */}
        <mesh position={[0, -0.42, 0]} receiveShadow>
          <boxGeometry args={[64, 0.25, 42]} />
          <meshStandardMaterial color="#071121" roughness={0.85} />
        </mesh>
        <Grid
          position={[0, -0.28, 0]}
          args={[80, 80]}
          cellSize={2}
          cellThickness={0.5}
          cellColor="#1e3a5f"
          sectionSize={10}
          sectionThickness={1}
          sectionColor="#0284c7"
          fadeDistance={75}
          infiniteGrid
        />

        {/* Emergency Ambulance Entrance Bay */}
        <mesh position={[-10.5, -0.25, 14.2]} receiveShadow>
          <boxGeometry args={[9, 0.08, 6.5]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <Text
          position={[-10.5, -0.18, 17.0]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.55}
          color="#ef4444"
          anchorX="center"
        >
          EMERGENCY AMBULANCE BAY
        </Text>
        <AmbulanceModel />

        {/* 5 Interactive Hospital Floors */}
        {floors.map((floor) => (
          <FloorUnit
            key={floor.id}
            floor={floor}
            rooms={rooms.filter((r) => r.floor_number === floor.floor_number)}
            visible={!!visibleFloors[floor.floor_number]}
            explodedView={explodedView}
            isIsolated={selectedFloor === floor.floor_number}
            selectedRoomId={selectedRoomId}
            highlightedRoomId={highlightedRoomId}
            onSelectRoom={handleSelectRoom}
          />
        ))}

        {/* Rooftop Helipad above Floor 5 */}
        <RooftopHelipad floor5Visible={!!visibleFloors[5]} explodedView={explodedView} />

        <CameraController focusTarget={cameraFocusTarget} />
      </Canvas>

      {/* Interactive HUD Controls */}
      <FloorControlsHUD />
    </div>
  );
}
