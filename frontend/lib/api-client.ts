import { getFirebaseIdToken } from '@/lib/firebase';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:8000';

export interface ApiUser {
  id: string;
  firebase_uid: string;
  email: string;
  full_name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
  total_sessions: number;
  contacts_count: number;
}

export interface ApiContact {
  id: string;
  user_id: string;
  name: string;
  relationship_type: string;
  phone: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiSession {
  session_id: string;
  user_id: string;
  status: 'created' | 'active' | 'stopped';
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  voice_monitoring_state: string;
  location_monitoring_state: string;
  created_at: string;
  updated_at: string;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getFirebaseIdToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new Error(
      `Cannot reach HERShield backend at ${API_BASE_URL}. Make sure FastAPI is running on port 8000.`
    );
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`;
    throw new Error(detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  registerUser: (payload: { full_name: string; email?: string; phone?: string }) =>
    apiFetch<ApiUser>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiFetch<ApiUser>('/api/v1/users/me'),

  updateMe: (payload: { full_name?: string; phone?: string }) =>
    apiFetch<ApiUser>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listContacts: () => apiFetch<ApiContact[]>('/api/v1/contacts'),

  createContact: (payload: {
    name: string;
    relationship_type: string;
    phone: string;
    is_primary: boolean;
  }) =>
    apiFetch<ApiContact>('/api/v1/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateContact: (
    contactId: string,
    payload: {
      name?: string;
      relationship_type?: string;
      phone?: string;
      is_primary?: boolean;
    }
  ) =>
    apiFetch<ApiContact>(`/api/v1/contacts/${contactId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteContact: (contactId: string) =>
    apiFetch<void>(`/api/v1/contacts/${contactId}`, {
      method: 'DELETE',
    }),

  createSession: (activateImmediately = false) =>
    apiFetch<ApiSession>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify({ activate_immediately: activateImmediately }),
    }),

  listSessions: () => apiFetch<ApiSession[]>('/api/v1/sessions'),

  updateSession: (sessionId: string, status: 'active' | 'stopped') =>
    apiFetch<ApiSession>(`/api/v1/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
