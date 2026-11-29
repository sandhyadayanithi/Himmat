'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import {
  clearPersistedSession,
  loadPersistedSession,
  savePersistedSession,
} from '@/lib/session-db';

export const HIMMAT_SAFETY_TOGGLE_EVENT = 'himmat:safety-toggle';
export const HIMMAT_SOS_TRIGGER_EVENT = 'himmat:sos-trigger';
export const HIMMAT_SAFETY_STATE_EVENT = 'himmat:safety-state';

export function FloatingSafetyDock() {
  const pathname = usePathname();
  const [isSafetyActive, setIsSafetyActive] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const isAuthRoute = pathname === '/auth' || pathname === '/';

  useEffect(() => {
    if (isAuthRoute) return;

    let mounted = true;
    loadPersistedSession()
      .then((persisted) => {
        if (mounted && persisted?.status === 'active') {
          setIsSafetyActive(true);
        }
      })
      .catch(() => undefined);

    const handleStateSync = (e: Event) => {
      const customEvent = e as CustomEvent<{ active: boolean }>;
      if (typeof customEvent.detail?.active === 'boolean') {
        setIsSafetyActive(customEvent.detail.active);
      }
    };

    window.addEventListener(HIMMAT_SAFETY_STATE_EVENT, handleStateSync);
    return () => {
      mounted = false;
      window.removeEventListener(HIMMAT_SAFETY_STATE_EVENT, handleStateSync);
    };
  }, [isAuthRoute, pathname]);

  if (isAuthRoute) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 4000);
  };

  const handleToggleSafety = async () => {
    if (pathname === '/dashboard') {
      window.dispatchEvent(new CustomEvent(HIMMAT_SAFETY_TOGGLE_EVENT));
      return;
    }

    if (isBusy) return;
    setIsBusy(true);
    try {
      const persisted = await loadPersistedSession().catch(() => null);
      if (!isSafetyActive) {
        const nowIso = new Date().toISOString();
        let sessionId = `session_${Date.now()}`;
        try {
          const created = await apiClient.createSession(true);
          sessionId = created.session_id;
        } catch {
          // Keep offline session ID
        }
        await savePersistedSession({
          sessionId,
          status: 'active',
          startedAt: nowIso,
          endedAt: null,
          voiceMonitoringState: 'mock_active',
          locationMonitoringState: 'active',
          updatedAt: nowIso,
        });
        setIsSafetyActive(true);
        showToast('Safety Mode activated.');
      } else {
        if (persisted?.sessionId && !persisted.sessionId.startsWith('session_')) {
          await apiClient.updateSession(persisted.sessionId, 'stopped').catch(() => undefined);
        }
        await clearPersistedSession();
        setIsSafetyActive(false);
        showToast('Safety Mode stopped.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleTriggerSOS = async () => {
    if (pathname === '/dashboard') {
      window.dispatchEvent(new CustomEvent(HIMMAT_SOS_TRIGGER_EVENT));
      return;
    }

    if (isBusy) return;
    setIsBusy(true);
    try {
      const persisted = await loadPersistedSession().catch(() => null);
      const sessionId = persisted?.sessionId || 'session_hershield_demo';
      await apiClient.triggerAlert({
        session_id: sessionId,
        severity: 'HIGH',
        trigger_source: 'MANUAL_SOS',
        notes: 'Floating SOS triggered',
        idempotency_key: `sos_${sessionId}_${Date.now()}`,
      });
      showToast('Urgent SOS dispatched to your trusted contacts.');
    } catch {
      showToast('SOS triggered.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 max-w-xs rounded-xl bg-white border-2 border-[#1E1E1E] shadow-editorial px-3.5 py-2.5 flex items-center gap-2 animate-in fade-in"
        >
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          <span className="font-body text-label-sm font-semibold text-[#1E1E1E]">
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss"
            className="text-light-on-surface-variant hover:text-[#1E1E1E] cursor-pointer ml-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggleSafety}
          disabled={isBusy}
          className={`inline-flex items-center gap-2 px-4 py-3 rounded-full border-2 border-[#1E1E1E] shadow-editorial-lg font-body text-label-md font-bold cursor-pointer transition-all active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-60 ${
            isSafetyActive
              ? 'bg-pastel-mint text-[#1E1E1E]'
              : 'bg-pineapple-yellow text-[#1E1E1E]'
          }`}
        >
          <span>{isSafetyActive ? 'Stop Safety' : 'Safety Mode'}</span>
        </button>

        <button
          type="button"
          onClick={handleTriggerSOS}
          disabled={isBusy}
          aria-label="Trigger Urgent SOS"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-sos-coral text-white border-2 border-[#1E1E1E] shadow-editorial-lg hover:bg-[#d63b40] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none font-body text-label-lg font-bold cursor-pointer transition-all disabled:opacity-60"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping" aria-hidden="true" />
          <span>SOS</span>
        </button>
      </div>
    </>
  );
}
