import { MOCK_USER } from '@/lib/mock-data';
import type { UserProfile } from '@/types/hershield';

const STORAGE_KEY = 'hershield_mock_user';

function computeInitials(name: string, email: string): string {
  const trimmed = name.trim();
  if (trimmed) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return trimmed.slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase() || 'HS';
}

export function createUserFromAuth(email: string, name?: string, id?: string): UserProfile {
  const displayName =
    name?.trim() ||
    email
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    MOCK_USER.name;

  return {
    id: id?.trim() || 'usr_mock_session',
    name: displayName,
    email: email.trim() || MOCK_USER.email,
    initials: computeInitials(displayName, email),
  };
}

export function saveMockSession(user: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function getMockSession(): UserProfile {
  if (typeof window === 'undefined') return MOCK_USER;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return MOCK_USER;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (parsed.name && parsed.email && parsed.initials) {
      return {
        id: parsed.id || MOCK_USER.id,
        name: parsed.name,
        email: parsed.email,
        initials: parsed.initials,
      };
    }
  } catch {
    // Ignore malformed storage
  }
  return MOCK_USER;
}

export function clearMockSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
