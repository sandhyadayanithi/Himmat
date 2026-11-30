'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  XCircle,
} from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { MOCK_USER } from '@/lib/mock-data';
import {
  clearMockSession,
  createUserFromAuth,
  getMockSession,
  saveMockSession,
} from '@/lib/auth-storage';
import { logoutUser } from '@/lib/auth-service';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiSession } from '@/lib/api-client';
import { clearPersistedSession, saveCachedStats } from '@/lib/session-db';
import { pushNotificationService } from '@/lib/push-notification-service';
import { formatLocalDateTime, parseUtcDate } from '@/lib/time';
import type { EmergencyAlertItem, UserProfile } from '@/types/hershield';

type HistoryFilter = 'all' | 'sessions' | 'alerts';

type TimelineEntry =
  | {
      kind: 'session';
      id: string;
      timestamp: number;
      session: ApiSession;
    }
  | {
      kind: 'alert';
      id: string;
      timestamp: number;
      alert: EmergencyAlertItem;
    };

function formatDateTime(iso?: string | null): string {
  return formatLocalDateTime(iso);
}

function formatSessionDurationText(startIso?: string | null, endIso?: string | null): string {
  const startDate = parseUtcDate(startIso);
  if (!startDate) return 'Not started';
  const start = startDate.getTime();
  const endDate = parseUtcDate(endIso);
  const end = endDate ? endDate.getTime() : Date.now();
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatMonitoringState(state?: string | null): string {
  if (!state) return 'stopped';
  return state.trim().toLowerCase().replace(/^mock_/, '') || 'stopped';
}

function getTriggerLabel(triggerSource: string): {
  label: string;
  isAutomatic: boolean;
} {
  switch (triggerSource) {
    case 'AUTOMATIC_VOICE_RISK':
      return { label: 'Automatic Distress Detected', isAutomatic: true };
    case 'SAFETY_CHECK_TIMEOUT':
      return { label: 'Automatic Distress Escalation', isAutomatic: true };
    case 'DURESS_TRIGGER':
      return { label: 'Duress SOS Triggered', isAutomatic: false };
    case 'MANUAL_SOS':
    default:
      return { label: 'Manual SOS Triggered', isAutomatic: false };
  }
}

export default function SafetyHistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [sessions, setSessions] = useState<ApiSession[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlertItem[]>([]);
  const [totalSessionsCount, setTotalSessionsCount] = useState<number>(0);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);

    try {
      const [me, sessionRows, alertRes] = await Promise.all([
        apiClient.getMe(),
        apiClient.listSessions(),
        apiClient.listMyAlerts(100),
      ]);

      const synced = createUserFromAuth(me.email, me.full_name, me.id);
      setUser(synced);
      saveMockSession(synced);
      saveCachedStats({
        total_sessions: me.total_sessions,
        contacts_count: me.contacts_count,
        last_session_at: me.last_session_at ?? null,
      });

      setTotalSessionsCount(me.total_sessions);
      setSessions(sessionRows);
      setAlerts(alertRes.alerts ?? []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load safety history from the database.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setUser(getMockSession());

    const auth = getFirebaseAuth();
    if (!auth) {
      setIsLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (!fbUser) {
        setIsLoading(false);
        return;
      }
      const base = createUserFromAuth(
        fbUser.email || MOCK_USER.email,
        fbUser.displayName || undefined
      );
      setUser(base);
      await fbUser.getIdToken(true).catch(() => null);
      await loadHistory(false);
    });

    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible' && auth.currentUser) {
        void loadHistory(true);
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, 10_000);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
      unsub();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [loadHistory]);

  const handleLogout = async () => {
    await logoutUser();
    await clearPersistedSession();
    router.push('/auth');
  };

  const timeline = useMemo<TimelineEntry[]>(() => {
    const items: TimelineEntry[] = [];

    if (filter === 'all' || filter === 'sessions') {
      for (const s of sessions) {
        const ts = new Date(s.started_at || s.created_at).getTime();
        items.push({
          kind: 'session',
          id: `session-${s.session_id}`,
          timestamp: Number.isNaN(ts) ? 0 : ts,
          session: s,
        });
      }
    }

    if (filter === 'all' || filter === 'alerts') {
      for (const a of alerts) {
        const ts = new Date(a.created_at || 0).getTime();
        items.push({
          kind: 'alert',
          id: `alert-${a.alert_id}`,
          timestamp: Number.isNaN(ts) ? 0 : ts,
          alert: a,
        });
      }
    }

    return items.sort((a, b) => b.timestamp - a.timestamp);
  }, [alerts, filter, sessions]);

  const pushNotifiedTotal = useMemo(() => {
    return alerts.reduce((acc, alert) => {
      const notifiedCount = (alert.notifications || []).filter(
        (n) =>
          n.channel === 'APPWRITE_PUSH' &&
          (n.status === 'SENT' ||
            n.status === 'OPENED' ||
            n.status === 'ACKNOWLEDGED')
      ).length;
      return acc + notifiedCount;
    }, 0);
  }, [alerts]);

  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-5xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {/* Page Heading */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-serif font-bold text-3xl sm:text-4xl text-[#1E1E1E]">
              Safety History
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Chronological record of your persisted safety sessions, SOS triggers, and alert deliveries.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => void loadHistory(true)}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </Button>
        </section>

        {/* Summary Metrics (Same Source of Truth as Dashboard & Profile) */}
        <section
          aria-label="Safety history summary"
          className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md"
        >
          <Card variant="elevated" className="p-gutter-md flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-pastel-butter border-2 border-[#1E1E1E] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
            </span>
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Total Safety Sessions
              </p>
              <p className="font-mono text-xl font-bold text-[#1E1E1E]">
                {totalSessionsCount}
              </p>
            </div>
          </Card>

          <Card variant="elevated" className="p-gutter-md flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-danger-tint border-2 border-[#1E1E1E] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-sos-coral" aria-hidden="true" />
            </span>
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                SOS & Distress Alerts
              </p>
              <p className="font-mono text-xl font-bold text-[#1E1E1E]">
                {alerts.length}
              </p>
            </div>
          </Card>

          <Card variant="elevated" className="p-gutter-md flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-pastel-mint border-2 border-[#1E1E1E] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
            </span>
            <div>
              <p className="font-body text-label-sm text-light-on-surface-variant">
                Push Alerts Sent / Acknowledged
              </p>
              <p className="font-mono text-xl font-bold text-[#1E1E1E]">
                {pushNotifiedTotal}
              </p>
            </div>
          </Card>
        </section>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter safety history">
          {(
            [
              { id: 'all', label: `All Activity (${sessions.length + alerts.length})` },
              { id: 'sessions', label: `Safety Sessions (${sessions.length})` },
              { id: 'alerts', label: `SOS & Distress Alerts (${alerts.length})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-2 rounded-lg font-body text-label-md font-semibold border-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-pastel-butter border-[#1E1E1E] shadow-editorial-sm text-[#1E1E1E]'
                    : 'bg-white border-light-outline-variant text-light-on-surface-variant hover:border-[#1E1E1E] hover:text-[#1E1E1E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <Card variant="outlined" className="p-gutter-md bg-red-50 border-2 border-[#1E1E1E]">
            <div className="flex items-center gap-2 text-red-900">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="font-body text-body-md font-semibold">{errorMessage}</p>
            </div>
          </Card>
        )}

        {/* Chronological Timeline */}
        {isLoading ? (
          <Card variant="outlined" className="p-gutter-lg text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Loading your persisted safety history...
            </p>
          </Card>
        ) : timeline.length === 0 ? (
          <Card variant="outlined" className="p-gutter-lg flex flex-col items-center gap-2 text-center">
            <History className="w-8 h-8 text-light-on-surface-variant" aria-hidden="true" />
            <h2 className="font-serif font-bold text-xl text-[#1E1E1E]">
              No activity recorded yet
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Start a Safety Mode session or trigger an SOS check from the Dashboard to see your timeline here.
            </p>
          </Card>
        ) : (
          <section aria-label="Chronological safety timeline" className="flex flex-col gap-gutter-md">
            {timeline.map((entry) => {
              if (entry.kind === 'session') {
                const s = entry.session;
                const isActive = s.status === 'active';
                return (
                  <Card
                    key={entry.id}
                    variant={isActive ? 'active' : 'elevated'}
                    className="p-gutter-md flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-9 h-9 rounded-lg border-2 border-[#1E1E1E] flex items-center justify-center shrink-0 ${
                            isActive ? 'bg-pastel-mint' : 'bg-pastel-butter'
                          }`}
                        >
                          {isActive ? (
                            <ShieldCheck className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
                          ) : (
                            <ShieldOff className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
                          )}
                        </span>
                        <div>
                          <h3 className="font-serif font-bold text-lg text-[#1E1E1E]">
                            Safety Session
                          </h3>
                          <p className="font-body text-label-sm text-light-on-surface-variant">
                            Started {formatDateTime(s.started_at || s.created_at)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge variant={isActive ? 'active' : 'inactive'}>
                        {s.status.toUpperCase()}
                      </StatusBadge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-light-outline-variant">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-light-on-surface-variant shrink-0" aria-hidden="true" />
                        <div className="text-xs">
                          <span className="text-light-on-surface-variant block">Duration</span>
                          <span className="font-mono font-bold text-[#1E1E1E]">
                            {formatSessionDurationText(s.started_at || s.created_at, s.ended_at)}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs">
                        <span className="text-light-on-surface-variant block">End Time</span>
                        <span className="font-body font-semibold text-[#1E1E1E]">
                          {s.ended_at ? formatDateTime(s.ended_at) : 'Active / Ongoing'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <Activity className="w-4 h-4 text-light-on-surface-variant shrink-0" aria-hidden="true" />
                        <div>
                          <span className="text-light-on-surface-variant block">Monitoring</span>
                          <span className="font-body font-semibold text-[#1E1E1E]">
                            GPS: {formatMonitoringState(s.location_monitoring_state)} · Voice:{' '}
                            {formatMonitoringState(s.voice_monitoring_state)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              }

              const a = entry.alert;
              const triggerInfo = getTriggerLabel(a.trigger_source);
              const hasLocation =
                typeof a.latitude === 'number' &&
                typeof a.longitude === 'number' &&
                Number.isFinite(a.latitude) &&
                Number.isFinite(a.longitude);
              const mapsUrl =
                a.maps_link ||
                (hasLocation ? `https://maps.google.com/?q=${a.latitude},${a.longitude}` : null);
              const notifLogs = a.notifications || [];
              const ackedLogs = notifLogs.filter((n) => n.status === 'ACKNOWLEDGED');
              const openedLogs = notifLogs.filter(
                (n) => n.status === 'OPENED' || n.status === 'ACKNOWLEDGED'
              );
              const deliveredLogs = notifLogs.filter((n) => n.status === 'SENT' || n.status === 'OPENED' || n.status === 'ACKNOWLEDGED');
              const failedLogs = notifLogs.filter((n) => n.status === 'FAILED');
              const firstError = notifLogs.find((n) => n.error_message)?.error_message;

              // Derive 3-state display
              const isResolved = a.status === 'RESOLVED';
              const isAcknowledged = a.status === 'ACKNOWLEDGED';
              const isUnacknowledged = a.status === 'UNACKNOWLEDGED';

              return (
                <Card
                  key={entry.id}
                  variant="outlined"
                  className="p-gutter-md bg-white border-2 border-[#1E1E1E] shadow-editorial-sm flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-lg border-2 border-[#1E1E1E] flex items-center justify-center shrink-0 ${
                          triggerInfo.isAutomatic ? 'bg-amber-200' : 'bg-sos-coral text-white'
                        }`}
                      >
                        {triggerInfo.isAutomatic ? (
                          <AlertTriangle className="w-5 h-5 text-[#1E1E1E]" aria-hidden="true" />
                        ) : (
                          <Radio className="w-5 h-5" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-serif font-bold text-lg text-[#1E1E1E]">
                            {triggerInfo.label}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-md border border-[#1E1E1E] font-mono text-[11px] font-bold ${
                              triggerInfo.isAutomatic
                                ? 'bg-amber-100 text-amber-950'
                                : 'bg-red-100 text-red-950'
                            }`}
                          >
                            {triggerInfo.isAutomatic ? 'AUTOMATIC' : 'MANUAL'}
                          </span>
                        </div>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          {formatDateTime(a.created_at)}
                        </p>
                      </div>
                    </div>

                    {isResolved ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 border-2 border-emerald-800 text-emerald-950 font-body text-label-sm font-bold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-800" />
                        RESOLVED
                      </span>
                    ) : isAcknowledged ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 border-2 border-blue-800 text-blue-950 font-body text-label-sm font-bold">
                        <ShieldCheck className="w-4 h-4 text-blue-800" />
                        ACKNOWLEDGED
                      </span>
                    ) : isUnacknowledged ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 border-2 border-amber-800 text-amber-950 font-body text-label-sm font-bold">
                        <Clock className="w-4 h-4 text-amber-800 animate-spin" />
                        UNACKNOWLEDGED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 border-2 border-neutral-800 text-neutral-900 font-body text-label-sm font-bold">
                        {a.status}
                      </span>
                    )}
                  </div>

                  {/* 3-State Lifecycle Status Summary Banner */}
                  <div className="rounded-lg p-2.5 border-2 text-xs font-body">
                    {isResolved ? (
                      <div className="flex items-center gap-2 text-emerald-900 bg-emerald-50 border-emerald-300 p-2 rounded">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                          <strong>Resolved:</strong> Sender confirmed safe{a.resolved_at ? ` at ${formatDateTime(a.resolved_at)}` : ''}.
                        </span>
                      </div>
                    ) : isAcknowledged ? (
                      <div className="flex items-center gap-2 text-blue-900 bg-blue-50 border-blue-300 p-2 rounded">
                        <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>
                          <strong>Acknowledged:</strong> Responded to by {ackedLogs.map((l) => l.contact_name).join(', ') || 'trusted contacts'}. Emergency remains active.
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-amber-900 bg-amber-50 border-amber-300 p-2 rounded">
                        <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          <strong>Waiting for response:</strong> Waiting for a trusted contact to acknowledge your SOS.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Location & Notification Summary */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant">
                    <div className="flex items-start gap-2 text-xs">
                      <MapPin className="w-4 h-4 text-[#1E1E1E] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col gap-0.5">
                        <span className="text-light-on-surface-variant">Location Attachment</span>
                        {hasLocation ? (
                          <>
                            <span className="font-body font-semibold text-[#1E1E1E]">
                              {a.address && a.address !== 'Location unavailable'
                                ? a.address
                                : `${a.latitude!.toFixed(5)}, ${a.longitude!.toFixed(5)}`}
                            </span>
                            {mapsUrl && (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#1E1E1E] underline decoration-pineapple-yellow decoration-2 underline-offset-2 hover:opacity-80"
                              >
                                <span>Open in Google Maps</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="font-body font-medium text-amber-800">
                            Location unavailable at dispatch time
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-xs">
                      <MessageSquare className="w-4 h-4 text-[#1E1E1E] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col gap-1">
                        <span className="text-light-on-surface-variant">Emergency Notification Status</span>
                        {notifLogs.length === 0 ? (
                          <span className="font-body font-medium text-light-on-surface-variant">
                            No trusted contacts notified
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {ackedLogs.length > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {ackedLogs.length} acknowledged
                                </span>
                              )}
                              {openedLogs.length > ackedLogs.length && (
                                <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
                                  {openedLogs.length - ackedLogs.length} opened
                                </span>
                              )}
                              {deliveredLogs.length > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                                  {deliveredLogs.length} delivered
                                </span>
                              )}
                              {failedLogs.length > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  {failedLogs.length} failed
                                </span>
                              )}
                            </div>
                            {firstError && (
                              <span className="text-[11px] text-light-on-surface-variant">
                                {firstError}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Contact Response & Acknowledgement Chips */}
                  {notifLogs.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {notifLogs.map((log) => {
                        const failed = log.status === 'FAILED';
                        const acked = log.status === 'ACKNOWLEDGED';
                        const opened = log.status === 'OPENED';
                        const pending = log.status === 'QUEUED' || log.status === 'CREATED';
                        return (
                          <span
                            key={log.id}
                            title={log.error_message || undefined}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-body ${
                              failed
                                ? 'bg-red-50 border-red-300 text-red-900'
                                : acked
                                ? 'bg-emerald-100 border-emerald-500 text-emerald-950 font-bold'
                                : opened
                                ? 'bg-blue-50 border-blue-300 text-blue-900'
                                : pending
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            }`}
                          >
                            <span className="font-semibold">{log.contact_name}</span>
                            <span className="font-mono text-[10px] uppercase">
                              · {acked ? 'ACKNOWLEDGED' : opened ? 'OPENED' : log.status}
                            </span>
                            {acked && log.acknowledged_at && (
                              <span className="text-[10px] text-emerald-800">
                                ({formatDateTime(log.acknowledged_at)})
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </Card>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
