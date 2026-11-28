/**
 * IndexedDB persistence for safe Safety Session recovery across PWA reloads.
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

const DB_NAME = 'hershield_d1_db';
const DB_VERSION = 1;
const SESSION_STORE = 'safety_session';
const ACTIVE_KEY = 'current_session';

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
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SESSION_STORE, 'readwrite');
      tx.objectStore(SESSION_STORE).put(session, ACTIVE_KEY);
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
    return result;
  } catch {
    return null;
  }
}

export async function clearPersistedSession(): Promise<void> {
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
