'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Radio,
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
import type { EmergencyAlertItem, UserProfile } from '@/types/hershield';

function AlertDetailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const alertId = searchParams.get('id');

  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [alert, setAlert] = useState<EmergencyAlertItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isResponding, setIsResponding] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [ackFeedback, setAckFeedback] = useState<string | null>(null);

  const loadAlert = useCallback(async (id: string, currentUserId?: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const detail = await apiClient.getAlertDetail(id);
      setAlert(detail);

      // If current user is a recipient, automatically mark as OPENED
      const isRecipient = (detail.notifications || []).some(
        (n) => n.recipient_user_id && n.recipient_user_id === currentUserId
      );
      if (isRecipient) {
        const opened = await apiClient.markAlertOpened(id).catch(() => null);
        if (opened) setAlert(opened);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load SOS alert details.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const stored = getMockSession();
    setUser(stored);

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
      await fbUser.getIdToken(true).catch(() => null);
      let resolvedId = stored.id;
      try {
        const me = await apiClient.getMe();
        const synced = createUserFromAuth(me.email, me.full_name, me.id);
        setUser(synced);
        resolvedId = me.id;
      } catch {
        // Keep stored profile
      }

      if (alertId) {
        await loadAlert(alertId, resolvedId);
      } else {
        setIsLoading(false);
      }
    });

    return () => unsub();
  }, [alertId, loadAlert]);

  const handleAcknowledge = async () => {
    if (!alertId) return;
    setIsResponding(true);
    try {
      const updated = await apiClient.acknowledgeAlert(alertId);
      setAlert(updated);
      setAckFeedback("You have marked yourself as responding. The sender can see your acknowledgement.");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to send acknowledgement.'
      );
    } finally {
      setIsResponding(false);
    }
  };

  const handleLogout = async () => {
    await pushNotificationService.unsubscribe();
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth).catch(() => undefined);
    clearMockSession();
    await clearPersistedSession();
    router.push('/auth');
  };

  const myNotif = (alert?.notifications || []).find(
    (n) => n.recipient_user_id && n.recipient_user_id === user.id
  );
  const alreadyAcked = myNotif?.status === 'ACKNOWLEDGED';
  const hasCoords =
    typeof alert?.latitude === 'number' &&
    typeof alert?.longitude === 'number' &&
    Number.isFinite(alert.latitude) &&
    Number.isFinite(alert.longitude);
  const mapsUrl =
    alert?.maps_link ||
    (hasCoords ? `https://maps.google.com/?q=${alert?.latitude},${alert?.longitude}` : null);

  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-3xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 font-body text-label-md font-semibold text-[#1E1E1E] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        {isLoading ? (
          <Card variant="outlined" className="p-gutter-lg text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Loading SOS emergency details...
            </p>
          </Card>
        ) : errorMessage ? (
          <Card variant="outlined" className="p-gutter-lg bg-red-50 border-2 border-[#1E1E1E]">
            <div className="flex items-center gap-2 text-red-900">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="font-body text-body-md font-semibold">{errorMessage}</p>
            </div>
          </Card>
        ) : !alert ? (
          <Card variant="outlined" className="p-gutter-lg text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              No emergency alert selected.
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
                  <Radio className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h1 className="font-serif font-bold text-2xl text-on-danger">
                    Emergency SOS Alert
                  </h1>
                  <p className="font-body text-sm text-light-on-surface-variant flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Triggered by <strong>{alert.user_name || 'Trusted Contact'}</strong> ·{' '}
                      {alert.created_at
                        ? new Date(alert.created_at).toLocaleString('en-IN')
                        : 'Just now'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-md bg-sos-coral border border-[#1E1E1E] text-white font-mono text-xs font-bold">
                  {alert.status}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-white border border-[#1E1E1E] text-[#1E1E1E] font-mono text-xs font-bold">
                  {alert.severity}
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
                        {alert.address && alert.address !== 'Location unavailable'
                          ? alert.address
                          : `${alert.latitude!.toFixed(5)}, ${alert.longitude!.toFixed(5)}`}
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

            {myNotif && alert.status !== 'RESOLVED' && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#1E1E1E]/15">
                <span className="font-body text-xs text-light-on-surface-variant">
                  Your status: <strong className="font-mono">{myNotif.status}</strong>
                </span>
                <Button
                  type="button"
                  variant={alreadyAcked ? 'secondary' : 'primary'}
                  size="lg"
                  disabled={isResponding || alreadyAcked}
                  onClick={() => void handleAcknowledge()}
                >
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  <span>
                    {alreadyAcked
                      ? 'Responding (Acknowledged)'
                      : isResponding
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

export default function AlertDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper-grid" />}>
      <AlertDetailContent />
    </Suspense>
  );
}
