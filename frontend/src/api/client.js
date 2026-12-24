const rawApiBase = (import.meta.env.VITE_API_BASE || '/api').trim().replace(/\/+$/, '');
const API_BASE =
  rawApiBase.startsWith('http') && !rawApiBase.endsWith('/api')
    ? `${rawApiBase}/api`
    : rawApiBase;

export function getStoredToken() {
  return localStorage.getItem('aegismed_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('aegismed_token', token);
  } else {
    localStorage.removeItem('aegismed_token');
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errDetail = `Request failed (${res.status}) [${API_BASE}${path}]`;
    try {
      const data = await res.json();
      if (data?.detail) {
        errDetail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse errors
    }
    const error = new Error(errDetail);
    error.status = res.status;
    throw error;
  }

  return res.json();
}

export const api = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getMe: () => request('/auth/me'),

  getFloors: () => request('/floors'),
  getRooms: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.floor_number != null) qs.set('floor_number', params.floor_number);
    if (params.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/rooms${suffix}`);
  },
  getRoom: (roomId) => request(`/rooms/${roomId}`),
  updateRoomStatus: (roomId, status) =>
    request(`/rooms/${roomId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  confirmCleaning: (roomId) =>
    request(`/rooms/${roomId}/confirm-cleaning`, {
      method: 'POST',
    }),

  getPatients: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status) qs.set('status', params.status);
    if (params.floor != null && params.floor !== '') qs.set('floor', params.floor);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/patients${suffix}`);
  },
  registerPatient: (payload) =>
    request('/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transferPatient: (patientId, targetRoomId, reason) =>
    request(`/patients/${patientId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ target_room_id: targetRoomId, reason }),
    }),
  dischargePatient: (patientId, dischargeNotes, requireCleaning = true) =>
    request(`/patients/${patientId}/discharge`, {
      method: 'POST',
      body: JSON.stringify({ discharge_notes: dischargeNotes, require_cleaning: requireCleaning }),
    }),

  aiSuggestRoom: (payload) =>
    request('/ai/suggest-room', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createAllocationRequest: (payload) =>
    request('/allocations/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getPendingAllocations: () => request('/allocations/pending'),
  approveAllocation: (allocationRequestId, roomId, reviewNotes) =>
    request('/allocations/approve', {
      method: 'POST',
      body: JSON.stringify({
        allocation_request_id: allocationRequestId,
        room_id: roomId,
        review_notes: reviewNotes,
      }),
    }),
  rejectAllocation: (allocationRequestId, reviewNotes) =>
    request('/allocations/reject', {
      method: 'POST',
      body: JSON.stringify({
        allocation_request_id: allocationRequestId,
        review_notes: reviewNotes,
      }),
    }),

  getDashboardStats: () => request('/dashboard/stats'),
  getAllocationHistory: (limit = 50) => request(`/allocations/history?limit=${limit}`),
  getNotifications: (limit = 40) => request(`/notifications?limit=${limit}`),
  markNotificationsRead: () =>
    request('/notifications/mark-read', {
      method: 'POST',
    }),
};
