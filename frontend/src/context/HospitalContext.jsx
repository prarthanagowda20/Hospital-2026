import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api/client';
import { useAuth } from './AuthContext';

const HospitalContext = createContext(null);

export function HospitalProvider({ children }) {
  const { user } = useAuth();

  const [floors, setFloors] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [patients, setPatients] = useState([]);
  const [pendingAllocations, setPendingAllocations] = useState([]);
  const [history, setHistory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [stats, setStats] = useState(null);
  const [loadingData, setLoadingData] = useState(false);

  // 3D Visualization UI state
  const [selectedFloor, setSelectedFloor] = useState(null); // null = All 5 Floors, or 1..5
  const [visibleFloors, setVisibleFloors] = useState({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
  });
  const [explodedView, setExplodedView] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [highlightedRoomId, setHighlightedRoomId] = useState(null);
  const [cameraFocusTarget, setCameraFocusTarget] = useState(null); // { position, target, key }
  const [toasts, setToasts] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);

  const wsRef = useRef(null);

  const addToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [floorsData, roomsData, patientsData, pendingData, historyData, notifData, statsData] =
        await Promise.all([
          api.getFloors(),
          api.getRooms(),
          api.getPatients(),
          api.getPendingAllocations(),
          api.getAllocationHistory(50),
          api.getNotifications(40),
          api.getDashboardStats(),
        ]);
      setFloors(floorsData);
      setRooms(roomsData);
      setPatients(patientsData);
      setPendingAllocations(pendingData);
      setHistory(historyData);
      setNotifications(notifData);
      setStats(statsData);
    } catch (err) {
      console.error('Failed to load hospital data:', err);
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshAll();
    } else {
      setFloors([]);
      setRooms([]);
      setPatients([]);
      setPendingAllocations([]);
      setHistory([]);
      setNotifications([]);
      setStats(null);
    }
  }, [user, refreshAll]);

  // Real-time WebSocket connection
  useEffect(() => {
    if (!user) return;
    let closedByUs = false;
    let retryTimer = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const rawWsUrl = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');
      const wsUrl = rawWsUrl
        ? (rawWsUrl.endsWith('/ws') ? rawWsUrl : `${rawWsUrl}/ws`)
        : `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.event === 'notification' && msg.data) {
            setNotifications((prev) => [msg.data, ...prev.filter((n) => n.id !== msg.data.id)].slice(0, 40));
            addToast({
              title: msg.data.title,
              message: msg.data.message,
              severity: msg.data.severity || 'info',
            });
          } else if (msg.event === 'hospital_update') {
            refreshAll();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUs) {
          retryTimer = setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByUs = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [user, refreshAll, addToast]);

  const toggleFloorVisibility = useCallback((floorNum) => {
    setVisibleFloors((prev) => ({ ...prev, [floorNum]: !prev[floorNum] }));
  }, []);

  const showAllFloors = useCallback(() => {
    setSelectedFloor(null);
    setVisibleFloors({ 1: true, 2: true, 3: true, 4: true, 5: true });
    setCameraFocusTarget({
      position: [28, 25, 34],
      target: [0, 10, 0],
      key: Date.now(),
    });
  }, []);

  const focusOnFloor = useCallback((floorNum) => {
    setSelectedFloor(floorNum);
    setVisibleFloors({
      1: floorNum === 1,
      2: floorNum === 2,
      3: floorNum === 3,
      4: floorNum === 4,
      5: floorNum === 5,
    });
    const floorY = (floorNum - 1) * 5.2;
    setCameraFocusTarget({
      position: [0, floorY + 21, 22],
      target: [0, floorY + 1, 0],
      key: Date.now(),
    });
  }, []);

  const focusOnRoom = useCallback(
    (roomOrId, openInspector = true) => {
      const room = typeof roomOrId === 'object' ? roomOrId : rooms.find((r) => r.id === roomOrId);
      if (!room) return;

      // Ensure floor is visible so user sees the room clearly
      setSelectedFloor(room.floor_number);
      setVisibleFloors({
        1: room.floor_number === 1,
        2: room.floor_number === 2,
        3: room.floor_number === 3,
        4: room.floor_number === 4,
        5: room.floor_number === 5,
      });

      const floorSpacing = explodedView ? 7.6 : 5.2;
      const floorY = (room.floor_number - 1) * floorSpacing;
      setHighlightedRoomId(room.id);
      if (openInspector) {
        setSelectedRoomId(room.id);
      }

      setCameraFocusTarget({
        position: [room.pos_x + 7, floorY + 11, room.pos_z + 11],
        target: [room.pos_x, floorY + 1.2, room.pos_z],
        key: Date.now(),
      });
    },
    [rooms, explodedView]
  );

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) || null;
  const unreadNotifications = notifications.filter((n) => !n.is_read).length;

  return (
    <HospitalContext.Provider
      value={{
        floors,
        rooms,
        patients,
        pendingAllocations,
        history,
        notifications,
        unreadNotifications,
        stats,
        loadingData,
        wsConnected,
        selectedFloor,
        setSelectedFloor,
        visibleFloors,
        toggleFloorVisibility,
        showAllFloors,
        focusOnFloor,
        focusOnRoom,
        explodedView,
        setExplodedView,
        selectedRoomId,
        setSelectedRoomId,
        selectedRoom,
        highlightedRoomId,
        setHighlightedRoomId,
        cameraFocusTarget,
        setCameraFocusTarget,
        refreshAll,
        toasts,
        addToast,
      }}
    >
      {children}
    </HospitalContext.Provider>
  );
}

export function useHospital() {
  return useContext(HospitalContext);
}
