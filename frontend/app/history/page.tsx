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
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiSession } from '@/lib/api-client';
import { clearPersistedSession, saveCachedStats } from '@/lib/session-db';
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
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatSessionDurationText(startIso?: string | null, endIso?: string | null): string {
  if (!startIso) return 'Not started';
  const start = new Date(startIso).getTime();
  if (Number.isNaN(start)) return '—';
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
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

    return () => unsub();
  }, [loadHistory]);

  const handleLogout = async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth).catch(() => undefined);
    }
    await clearPersistedSession();
    clearMockSession();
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
                            GPS: {s.location_monitoring_state} · Voice: {s.voice_monitoring_state}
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
              const pushLogs = (a.notifications || []).filter((n) => n.channel === 'APPWRITE_PUSH');
              const pushAcked = pushLogs.filter((n) => n.status === 'ACKNOWLEDGED').length;
              const pushOpened = pushLogs.filter(
                (n) => n.status === 'OPENED' || n.status === 'ACKNOWLEDGED'
              ).length;
              const pushSent = pushLogs.filter((n) => n.status === 'SENT').length;
              const pushQueued = pushLogs.filter(
                (n) => n.status === 'QUEUED' || n.status === 'CREATED'
              ).length;
              const pushFailed = pushLogs.filter((n) => n.status === 'FAILED').length;
              const firstPushError = pushLogs.find((n) => n.error_message)?.error_message;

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

                    {a.status === 'RESOLVED' ? (
                      <StatusBadge variant="active">{a.status}</StatusBadge>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sos-coral border-2 border-[#1E1E1E] text-white font-body text-label-sm font-bold">
                        {a.status}
                      </span>
                    )}
                  </div>

                  {/* Location & SMS Summary */}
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
                        <span className="text-light-on-surface-variant">Push &amp; Response Status</span>
                        {pushLogs.length === 0 ? (
                          <span className="font-body font-medium text-light-on-surface-variant">
                            No trusted contacts notified
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {pushAcked > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  {pushAcked} responding
                                </span>
                              )}
                              {pushOpened > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                                  {pushOpened} opened
                                </span>
                              )}
                              {pushSent > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                                  {pushSent} push sent
                                </span>
                              )}
                              {pushQueued > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                  {pushQueued} queued / in-app
                                </span>
                              )}
                              {pushFailed > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  {pushFailed} failed
                                </span>
                              )}
                            </div>
                            {firstPushError && (
                              <span className="text-[11px] text-light-on-surface-variant">
                                {firstPushError}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Contact Push & Acknowledgement Chips */}
                  {pushLogs.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {pushLogs.map((log) => {
                        const failed = log.status === 'FAILED';
                        const acked = log.status === 'ACKNOWLEDGED';
                        const pending = log.status === 'QUEUED' || log.status === 'CREATED';
                        return (
                          <span
                            key={log.id}
                            title={log.error_message || undefined}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-body ${
                              failed
                                ? 'bg-red-50 border-red-300 text-red-900'
                                : acked
                                ? 'bg-emerald-100 border-emerald-500 text-emerald-950'
                                : pending
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            }`}
                          >
                            <span className="font-semibold">{log.contact_name}</span>
                            <span className="font-mono text-[10px] font-bold uppercase">
                              · {log.status}
                            </span>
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
