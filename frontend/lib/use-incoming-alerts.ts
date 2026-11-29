'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { HIMMAT_INCOMING_PUSH_EVENT } from '@/lib/push-notification-service';
import type { IncomingAlertItem } from '@/types/hershield';

export const HIMMAT_ALERTS_UPDATED_EVENT = 'himmat:alerts-updated';

/**
 * Dispatch an event when alerts are updated, acknowledged, or resolved
 * so all navbar badges and open alert views synchronize immediately.
 */
export function broadcastAlertsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(HIMMAT_ALERTS_UPDATED_EVENT));
  }
}

interface UseIncomingAlertsOptions {
  pollIntervalMs?: number;
  enabled?: boolean;
}

export function useIncomingAlerts(options: UseIncomingAlertsOptions = {}) {
  const { pollIntervalMs = 15000, enabled = true } = options;

  const [alerts, setAlerts] = useState<IncomingAlertItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);

  const fetchAlerts = useCallback(async () => {
    if (!enabled || isFetchingRef.current) return alerts;
    isFetchingRef.current = true;
    try {
      const res = await apiClient.listIncomingAlerts(50);
      const items = res.alerts || [];
      setAlerts(items);
      setError(null);
      return items;
    } catch (err) {
      // Do not surface transient network blips as hard errors unless empty
      const msg = err instanceof Error ? err.message : 'Failed to fetch incoming alerts';
      setError(msg);
      return [];
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [enabled]);

  const acknowledge = useCallback(
    async (alertId: string) => {
      try {
        await apiClient.acknowledgeAlert(alertId);
        // Optimistically update local state immediately
        setAlerts((prev) =>
          prev.map((item) =>
            item.alert_id === alertId
              ? {
                  ...item,
                  notification_status: 'ACKNOWLEDGED',
                  acknowledged_at: new Date().toISOString(),
                }
              : item
          )
        );
        broadcastAlertsUpdated();
      } catch (err) {
        throw err;
      }
    },
    []
  );

  useEffect(() => {
    if (!enabled) return;

    setIsLoading(true);
    void fetchAlerts();

    const handleUpdate = () => {
      void fetchAlerts();
    };

    window.addEventListener(HIMMAT_INCOMING_PUSH_EVENT, handleUpdate);
    window.addEventListener(HIMMAT_ALERTS_UPDATED_EVENT, handleUpdate);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchAlerts();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let intervalId: NodeJS.Timeout | null = null;
    if (pollIntervalMs > 0) {
      intervalId = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          void fetchAlerts();
        }
      }, pollIntervalMs);
    }

    return () => {
      window.removeEventListener(HIMMAT_INCOMING_PUSH_EVENT, handleUpdate);
      window.removeEventListener(HIMMAT_ALERTS_UPDATED_EVENT, handleUpdate);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (intervalId) clearInterval(intervalId);
    };
  }, [enabled, fetchAlerts, pollIntervalMs]);

  // Derived alert lists
  const unacknowledgedAlerts = alerts.filter(
    (a) => a.alert_status !== 'RESOLVED' && a.notification_status !== 'ACKNOWLEDGED'
  );

  const acknowledgedAlerts = alerts.filter(
    (a) => a.alert_status !== 'RESOLVED' && a.notification_status === 'ACKNOWLEDGED'
  );

  const resolvedAlerts = alerts.filter((a) => a.alert_status === 'RESOLVED');

  const unacknowledgedCount = unacknowledgedAlerts.length;

  return {
    alerts,
    unacknowledgedAlerts,
    acknowledgedAlerts,
    resolvedAlerts,
    unacknowledgedCount,
    isLoading,
    error,
    refresh: fetchAlerts,
    acknowledge,
  };
}
