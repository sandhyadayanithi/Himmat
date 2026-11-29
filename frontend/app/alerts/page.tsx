'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MOCK_USER } from '@/lib/mock-data';
import { clearMockSession, createUserFromAuth, getMockSession } from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient } from '@/lib/api-client';
import { clearPersistedSession } from '@/lib/session-db';
import { pushNotificationService } from '@/lib/push-notification-service';
import { broadcastAlertsUpdated, useIncomingAlerts } from '@/lib/use-incoming-alerts';
import type { EmergencyAlertItem, IncomingAlertItem, UserProfile } from '@/types/hershield';

type TabKey = 'unacknowledged' | 'acknowledged' | 'resolved';

function AlertContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const alertId = searchParams.get('id');

  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [activeTab, setActiveTab] = useState<TabKey>('unacknowledged');
  const [respondingAlertId, setRespondingAlertId] = useState<string | null>(null);
  const [ackFeedback, setAckFeedback] = useState<string | null>(null);

  // Single alert detail view state (when ?id=... is present)
  const [detailAlert, setDetailAlert] = useState<EmergencyAlertItem | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Incoming alerts list hook (with auto-polling and event listeners)
  const {
    unacknowledgedAlerts,
    acknowledgedAlerts,
    resolvedAlerts,
    unacknowledgedCount,
    isLoading: isListLoading,
    refresh: refreshList,
    acknowledge: acknowledgeAlert,
  } = useIncomingAlerts({ pollIntervalMs: 15000 });

  // Load single alert detail when ?id=... is provided
  const loadAlertDetail = useCallback(async (id: string, currentUserId?: string) => {
    setIsDetailLoading(true);
    setDetailError(null);
    try {
      const detail = await apiClient.getAlertDetail(id);
      setDetailAlert(detail);

      // If current user is an intended recipient, mark as OPENED
      const isRecipient = (detail.notifications || []).some(
        (n) => n.recipient_user_id && n.recipient_user_id === currentUserId
      );
      if (isRecipient) {
        const opened = await apiClient.markAlertOpened(id).catch(() => null);
        if (opened) setDetailAlert(opened);
        broadcastAlertsUpdated();
      }
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : 'Unable to load SOS alert details.'
      );
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  // Auth bootstrap
  useEffect(() => {
    const stored = getMockSession();
    setUser(stored);

    const auth = getFirebaseAuth();
    if (!auth) {
      if (alertId) void loadAlertDetail(alertId, stored.id);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (!fbUser) return;
      await fbUser.getIdToken(true).catch(() => null);
      let resolvedId = stored.id;
      try {
        const me = await apiClient.getMe();
        const synced = createUserFromAuth(me.email, me.full_name, me.id);
        setUser(synced);
        resolvedId = me.id;
      } catch {
        // Keep stored session
      }

      if (alertId) {
        await loadAlertDetail(alertId, resolvedId);
      }
    });

    return () => unsub();
  }, [alertId, loadAlertDetail]);

  const handleLogout = async () => {
    await pushNotificationService.unsubscribe();
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth).catch(() => undefined);
    clearMockSession();
    await clearPersistedSession();
    router.push('/auth');
  };

  // Handle responding / acknowledging an alert from either list or detail view
  const handleAcknowledge = async (targetAlertId: string) => {
    setRespondingAlertId(targetAlertId);
    setAckFeedback(null);
    try {
      await acknowledgeAlert(targetAlertId);
      if (detailAlert && detailAlert.alert_id === targetAlertId) {
        const updated = await apiClient.getAlertDetail(targetAlertId).catch(() => null);
        if (updated) setDetailAlert(updated);
      }
      setAckFeedback("You have marked yourself as responding. The sender has been notified.");
    } catch (err) {
      setAckFeedback(
        err instanceof Error ? `Failed: ${err.message}` : 'Failed to record acknowledgement.'
      );
    } finally {
      setRespondingAlertId(null);
    }
  };

  // Determine which list to display based on active tab
  const tabAlerts: IncomingAlertItem[] =
    activeTab === 'unacknowledged'
      ? unacknowledgedAlerts
      : activeTab === 'acknowledged'
      ? acknowledgedAlerts
      : resolvedAlerts;

  // --------------------------------------------------------------------------
  // Render: Single Alert Detail View (when ?id=... is in URL)
  // --------------------------------------------------------------------------
  if (alertId) {
    const myNotif = (detailAlert?.notifications || []).find(
      (n) => n.recipient_user_id && n.recipient_user_id === user.id
    );
    const alreadyAcked = myNotif?.status === 'ACKNOWLEDGED';
    const hasCoords =
      typeof detailAlert?.latitude === 'number' &&
      typeof detailAlert?.longitude === 'number' &&
      Number.isFinite(detailAlert.latitude) &&
      Number.isFinite(detailAlert.longitude);
    const mapsUrl =
      detailAlert?.maps_link ||
      (hasCoords
        ? `https://maps.google.com/?q=${detailAlert?.latitude},${detailAlert?.longitude}`
        : null);

    return (
      <div className="min-h-screen flex flex-col bg-paper-grid">
        <Header user={user} onLogout={handleLogout} unacknowledgedAlertsCount={unacknowledgedCount} />

        <main className="flex-1 w-full max-w-3xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
          <div>
            <Link
              href="/alerts"
              className="inline-flex items-center gap-1.5 font-body text-label-md font-semibold text-[#1E1E1E] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to all SOS Alerts</span>
            </Link>
          </div>

          {isDetailLoading ? (
            <Card variant="outlined" className="p-gutter-lg text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Loading emergency details...
              </p>
            </Card>
          ) : detailError ? (
            <Card variant="outlined" className="p-gutter-lg bg-red-50 border-2 border-[#1E1E1E]">
              <div className="flex items-center gap-2 text-red-900">
                <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <p className="font-body text-body-md font-semibold">{detailError}</p>
              </div>
            </Card>
          ) : !detailAlert ? (
            <Card variant="outlined" className="p-gutter-lg text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Emergency alert not found.
              </p>
            </Card>
          ) : (
            <Card
              variant="outlined"
              className="p-gutter-lg border-2 border-[#1E1E1E] bg-danger-tint shadow-editorial flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-lg bg-sos-coral border-2 border-[#1E1E1E] text-white flex items-center justify-center">
                    <Radio className="w-5 h-5 animate-pulse" aria-hidden="true" />
                  </span>
                  <div>
                    <h1 className="font-serif font-bold text-2xl text-on-danger">
                      Emergency SOS Alert
                    </h1>
                    <p className="font-body text-sm text-light-on-surface-variant flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Triggered by <strong>{detailAlert.user_name || 'Trusted Contact'}</strong> ·{' '}
                        {detailAlert.created_at
                          ? new Date(detailAlert.created_at).toLocaleString('en-IN')
                          : 'Just now'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md bg-sos-coral border border-[#1E1E1E] text-white font-mono text-xs font-bold">
                    {detailAlert.status}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-[#1E1E1E] text-[#1E1E1E] font-mono text-xs font-bold">
                    {detailAlert.severity}
                  </span>
                </div>
              </div>

              {ackFeedback && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-400 px-3 py-2 text-emerald-950 font-body text-sm font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>{ackFeedback}</span>
                </div>
              )}

              <div className="p-gutter-md rounded-xl bg-white border-2 border-[#1E1E1E] flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-5 h-5 text-sos-coral shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <span className="font-body text-label-sm text-light-on-surface-variant">
                      Reported Location
                    </span>
                    {hasCoords ? (
                      <>
                        <span className="font-body text-body-md font-semibold text-[#1E1E1E]">
                          {detailAlert.address && detailAlert.address !== 'Location unavailable'
                            ? detailAlert.address
                            : `${detailAlert.latitude!.toFixed(5)}, ${detailAlert.longitude!.toFixed(5)}`}
                        </span>
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-body text-sm font-bold text-[#1E1E1E] underline decoration-pineapple-yellow decoration-2 underline-offset-2"
                          >
                            <span>Open Location in Google Maps</span>
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="font-body text-sm text-amber-800">
                        GPS coordinates were unavailable when this alert was triggered.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {myNotif && detailAlert.status !== 'RESOLVED' && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#1E1E1E]/15">
                  <span className="font-body text-xs text-light-on-surface-variant">
                    Your response status: <strong className="font-mono text-[#1E1E1E]">{myNotif.status}</strong>
                  </span>
                  <Button
                    type="button"
                    variant={alreadyAcked ? 'secondary' : 'primary'}
                    size="lg"
                    disabled={respondingAlertId === alertId || alreadyAcked}
                    onClick={() => void handleAcknowledge(alertId)}
                  >
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    <span>
                      {alreadyAcked
                        ? 'Responding (Acknowledged)'
                        : respondingAlertId === alertId
                        ? 'Sending...'
                        : "I'm responding"}
                    </span>
                  </Button>
                </div>
              )}
            </Card>
          )}
        </main>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Render: Dedicated SOS Alerts Hub (Categorized Tabs)
  // --------------------------------------------------------------------------
  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header user={user} onLogout={handleLogout} unacknowledgedAlertsCount={unacknowledgedCount} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex flex-col gap-gutter-md pb-24">
        {/* Page Title & Subtitle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-sos-coral border-2 border-[#1E1E1E] text-white flex items-center justify-center shadow-editorial-sm shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-serif font-bold text-2xl sm:text-3xl text-[#1E1E1E]">
                Received SOS Alerts
              </h1>
              <p className="font-body text-sm text-light-on-surface-variant">
                Review distress alerts from your trusted contacts and respond immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void refreshList()}
            disabled={isListLoading}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border-2 border-[#1E1E1E] shadow-editorial-sm text-xs font-bold text-[#1E1E1E] hover:bg-pastel-butter self-start sm:self-auto transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh alerts"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isListLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Global Feedback Banner */}
        {ackFeedback && (
          <div className="rounded-xl border-2 border-[#1E1E1E] bg-emerald-50 px-4 py-2.5 shadow-editorial-sm flex items-center justify-between gap-2 text-emerald-950 font-body text-sm font-semibold animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{ackFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setAckFeedback(null)}
              className="text-xs text-emerald-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Alert categories"
          className="flex flex-wrap items-center gap-2 border-b-2 border-[#1E1E1E]/20 pb-2 pt-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'unacknowledged'}
            onClick={() => setActiveTab('unacknowledged')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-body text-sm font-bold border-2 transition-all cursor-pointer ${
              activeTab === 'unacknowledged'
                ? 'bg-sos-coral text-white border-[#1E1E1E] shadow-editorial-sm'
                : 'bg-white text-light-on-surface-variant border-[#1E1E1E]/40 hover:border-[#1E1E1E] hover:text-[#1E1E1E]'
            }`}
          >
            <BellRing className={`w-4 h-4 ${unacknowledgedCount > 0 ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <span>Unacknowledged</span>
            {unacknowledgedAlerts.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full font-mono text-[11px] font-bold ${
                  activeTab === 'unacknowledged'
                    ? 'bg-white text-sos-coral'
                    : 'bg-sos-coral text-white animate-pulse'
                }`}
              >
                {unacknowledgedAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'acknowledged'}
            onClick={() => setActiveTab('acknowledged')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-body text-sm font-bold border-2 transition-all cursor-pointer ${
              activeTab === 'acknowledged'
                ? 'bg-pastel-butter text-[#1E1E1E] border-[#1E1E1E] shadow-editorial-sm'
                : 'bg-white text-light-on-surface-variant border-[#1E1E1E]/40 hover:border-[#1E1E1E] hover:text-[#1E1E1E]'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <span>Acknowledged</span>
            {acknowledgedAlerts.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-[#1E1E1E] text-white font-mono text-[11px] font-bold">
                {acknowledgedAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'resolved'}
            onClick={() => setActiveTab('resolved')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-body text-sm font-bold border-2 transition-all cursor-pointer ${
              activeTab === 'resolved'
                ? 'bg-pastel-mint text-[#1E1E1E] border-[#1E1E1E] shadow-editorial-sm'
                : 'bg-white text-light-on-surface-variant border-[#1E1E1E]/40 hover:border-[#1E1E1E] hover:text-[#1E1E1E]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-[#1E1E1E]" aria-hidden="true" />
            <span>Resolved</span>
            {resolvedAlerts.length > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-light-surface-container-high text-[#1E1E1E] border border-[#1E1E1E] font-mono text-[11px] font-bold">
                {resolvedAlerts.length}
              </span>
            )}
          </button>
        </div>

        {/* Tab Content */}
        <section aria-label={`${activeTab} emergency alerts`} className="flex flex-col gap-3 pt-1">
          {tabAlerts.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-[#1E1E1E]/30 bg-white/60 p-8 text-center flex flex-col items-center justify-center gap-2">
              {activeTab === 'unacknowledged' ? (
                <>
                  <span className="w-10 h-10 rounded-full bg-pastel-mint text-emerald-800 flex items-center justify-center border-2 border-[#1E1E1E]">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <p className="font-serif font-bold text-lg text-[#1E1E1E]">All Clear</p>
                  <p className="font-body text-sm text-light-on-surface-variant max-w-sm">
                    No unacknowledged emergency alerts. You will see emergency alerts here the moment a trusted contact triggers SOS.
                  </p>
                </>
              ) : activeTab === 'acknowledged' ? (
                <>
                  <span className="w-10 h-10 rounded-full bg-pastel-butter text-[#1E1E1E] flex items-center justify-center border-2 border-[#1E1E1E]">
                    <Clock className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <p className="font-serif font-bold text-lg text-[#1E1E1E]">No Acknowledged Alerts</p>
                  <p className="font-body text-sm text-light-on-surface-variant max-w-sm">
                    Alerts that you have acknowledged and are actively responding to will appear here until resolved by the sender.
                  </p>
                </>
              ) : (
                <>
                  <span className="w-10 h-10 rounded-full bg-light-surface-container text-light-on-surface-variant flex items-center justify-center border-2 border-[#1E1E1E]">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <p className="font-serif font-bold text-lg text-[#1E1E1E]">No Resolved Alerts</p>
                  <p className="font-body text-sm text-light-on-surface-variant max-w-sm">
                    Past emergency distress alerts that have been safely resolved will be archived here.
                  </p>
                </>
              )}
            </div>
          ) : (
            tabAlerts.map((item) => {
              const isUnacked = item.notification_status !== 'ACKNOWLEDGED' && item.alert_status !== 'RESOLVED';
              const hasCoords =
                typeof item.latitude === 'number' &&
                typeof item.longitude === 'number' &&
                Number.isFinite(item.latitude) &&
                Number.isFinite(item.longitude);
              const mapsUrl =
                item.maps_link ||
                (hasCoords ? `https://maps.google.com/?q=${item.latitude},${item.longitude}` : null);

              return (
                <div
                  key={item.notification_id}
                  className={`rounded-xl border-2 border-[#1E1E1E] p-4 flex flex-col gap-3 transition-all ${
                    isUnacked
                      ? 'bg-danger-tint shadow-editorial'
                      : item.alert_status === 'RESOLVED'
                      ? 'bg-[#FAF8F5] opacity-90 shadow-editorial-sm'
                      : 'bg-white shadow-editorial-sm'
                  }`}
                >
                  {/* Top row: Sender, Status Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-pastel-lavender border-2 border-[#1E1E1E] flex items-center justify-center font-serif font-bold text-sm text-[#1E1E1E]">
                        {(item.sender_name || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col">
                        <span className="font-serif font-bold text-base text-[#1E1E1E]">
                          {item.sender_name}
                        </span>
                        <span className="font-body text-xs text-light-on-surface-variant flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {item.created_at
                              ? new Date(item.created_at).toLocaleString('en-IN')
                              : 'Just now'}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-white border border-[#1E1E1E] font-mono text-[11px] font-bold text-[#1E1E1E]">
                        {item.severity}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border border-[#1E1E1E] font-mono text-[11px] font-bold ${
                          item.alert_status === 'RESOLVED'
                            ? 'bg-pastel-mint text-[#1E1E1E]'
                            : 'bg-sos-coral text-white'
                        }`}
                      >
                        {item.alert_status}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-pastel-butter border border-[#1E1E1E] font-mono text-[11px] font-bold text-[#1E1E1E]">
                        {item.notification_status}
                      </span>
                    </div>
                  </div>

                  {/* Location Preview */}
                  <div className="rounded-lg bg-white/90 border border-[#1E1E1E]/20 px-3 py-2 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-sos-coral shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col text-xs font-body">
                        <span className="font-semibold text-[#1E1E1E]">
                          {item.address && item.address !== 'Location unavailable'
                            ? item.address
                            : hasCoords
                            ? `${item.latitude!.toFixed(4)}, ${item.longitude!.toFixed(4)}`
                            : 'Location unavailable'}
                        </span>
                      </div>
                    </div>

                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E1E1E] underline decoration-pineapple-yellow decoration-2 underline-offset-2 shrink-0 hover:opacity-80"
                      >
                        <span>Map</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {/* Action Bar & Acknowledged guidance */}
                  {activeTab === 'acknowledged' && item.alert_status !== 'RESOLVED' && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-2.5 text-xs text-emerald-950 font-body flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">
                          You acknowledged this emergency{item.acknowledged_at ? ` at ${new Date(item.acknowledged_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.
                        </p>
                        <p className="text-[11px] text-emerald-800 mt-0.5">
                          The emergency remains active until the person who triggered it confirms they are safe.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1E1E1E]/10">
                    <span className="text-[11px] font-body text-light-on-surface-variant">
                      {isUnacked ? (
                        <strong className="text-red-700 font-semibold">Requires immediate response</strong>
                      ) : item.alert_status === 'RESOLVED' ? (
                        <span className="text-light-on-surface-variant font-medium">
                          Emergency ended · Resolved by sender
                        </span>
                      ) : (
                        <span className="text-emerald-800 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 inline" /> Responding
                        </span>
                      )}
                    </span>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/alerts?id=${encodeURIComponent(item.alert_id)}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border-2 border-[#1E1E1E] shadow-editorial-sm font-body text-xs font-bold text-[#1E1E1E] hover:bg-pastel-butter transition-colors"
                      >
                        <span>{item.alert_status === 'RESOLVED' ? 'View Details' : 'View Emergency'}</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>

                      {isUnacked && (
                        <button
                          type="button"
                          disabled={respondingAlertId === item.alert_id}
                          onClick={() => void handleAcknowledge(item.alert_id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pineapple-yellow border-2 border-[#1E1E1E] shadow-editorial-sm font-body text-xs font-bold text-[#1E1E1E] hover:opacity-90 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {respondingAlertId === item.alert_id ? 'Sending...' : "I'm responding"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}

export default function AlertsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper-grid" />}>
      <AlertContent />
    </Suspense>
  );
}
