/**
 * Persistence for safe Safety Session recovery and stats caching across PWA reloads.
 * Combines immediate synchronous localStorage with IndexedDB for robust recovery.
 */

export interface PersistedSafetySession {
  sessionId: string;
  status: 'created' | 'active' | 'stopped';
  startedAt: string | null;
  endedAt: string | null;
  voiceMonitoringState: string;
  locationMonitoringState: string;
  updatedAt: string;
}

export interface CachedDashboardStats {
  total_sessions: number;
  contacts_count: number;
  last_session_at: string | null;
  cachedAt: number;
}

const DB_NAME = 'hershield_d1_db';
const DB_VERSION = 1;
const SESSION_STORE = 'safety_session';
const ACTIVE_KEY = 'current_session';
const STORAGE_KEY = 'hershield_active_safety_session';
const STATS_STORAGE_KEY = 'hershield_cached_stats';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SESSION_STORE)) {
        db.createObjectStore(SESSION_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error instanceof Error ? request.error : new Error('Failed to open IndexedDB'));
  });
}

export async function savePersistedSession(session: PersistedSafetySession): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      if (session.status === 'active') {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore localStorage errors
    }
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SESSION_STORE, 'readwrite');
      if (session.status === 'active') {
        tx.objectStore(SESSION_STORE).put(session, ACTIVE_KEY);
      } else {
        tx.objectStore(SESSION_STORE).delete(ACTIVE_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error instanceof Error ? tx.error : new Error('IndexedDB write failed'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors in restricted browsing contexts
  }
}

export async function loadPersistedSession(): Promise<PersistedSafetySession | null> {
  // First check synchronous localStorage for instant check
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedSafetySession;
        if (parsed?.status === 'active') {
          return parsed;
        }
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Fall through to IndexedDB
    }
  }

  try {
    const db = await openDatabase();
    const result = await new Promise<PersistedSafetySession | null>((resolve, reject) => {
      const tx = db.transaction(SESSION_STORE, 'readonly');
      const req = tx.objectStore(SESSION_STORE).get(ACTIVE_KEY);
      req.onsuccess = () => resolve((req.result as PersistedSafetySession) ?? null);
      req.onerror = () =>
        reject(req.error instanceof Error ? req.error : new Error('IndexedDB read failed'));
    });
    db.close();

    if (result && result.status !== 'active') {
      await clearPersistedSession();
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

export async function clearPersistedSession(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SESSION_STORE, 'readwrite');
      tx.objectStore(SESSION_STORE).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error instanceof Error ? tx.error : new Error('IndexedDB delete failed'));
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors
  }
}

export function saveCachedStats(stats: Omit<CachedDashboardStats, 'cachedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedDashboardStats = { ...stats, cachedAt: Date.now() };
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function loadCachedStats(): CachedDashboardStats | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDashboardStats;
    if (typeof parsed?.total_sessions === 'number' && typeof parsed?.contacts_count === 'number') {
      return parsed;
    }
  } catch {
    // Ignore parsing errors
  }
  return null;
}
