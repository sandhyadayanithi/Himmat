'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { BellRing, Clock, Shield, UserCheck, Users } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MOCK_USER } from '@/lib/mock-data';
import { logoutUser } from '@/lib/auth-service';
import {
  clearMockSession,
  createUserFromAuth,
  getMockSession,
  saveMockSession,
} from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient } from '@/lib/api-client';
import { pushNotificationService } from '@/lib/push-notification-service';
import { clearPersistedSession, loadCachedStats, saveCachedStats } from '@/lib/session-db';
import type { UserProfile } from '@/types/hershield';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [fullName, setFullName] = useState(MOCK_USER.name);
  const [phone, setPhone] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [totalSessions, setTotalSessions] = useState<number>(() => {
    const cached = typeof window !== 'undefined' ? loadCachedStats() : null;
    return cached?.total_sessions ?? 0;
  });
  const [contactsCount, setContactsCount] = useState<number>(() => {
    const cached = typeof window !== 'undefined' ? loadCachedStats() : null;
    return cached?.contacts_count ?? 0;
  });
  const [lastSessionAt, setLastSessionAt] = useState<string | null>(() => {
    const cached = typeof window !== 'undefined' ? loadCachedStats() : null;
    return cached?.last_session_at ?? null;
  });
  const [hasActiveSession, setHasActiveSession] = useState<boolean>(false);
  const [testPushLoading, setTestPushLoading] = useState(false);
  const [testPushResult, setTestPushResult] = useState<string | null>(null);

  const handleTestPush = async () => {
    setTestPushLoading(true);
    setTestPushResult(null);
    try {
      await pushNotificationService.autoRegisterOnLogin(user.id);
      const res = await pushNotificationService.sendTestPush();
      if (res.success) {
        setTestPushResult(`✅ Test alert sent to ${res.devices_count || 1} registered device(s)!`);
      } else {
        setTestPushResult(`⚠️ ${res.message || 'Push test failed'}`);
      }
    } catch (err) {
      setTestPushResult(`❌ ${err instanceof Error ? err.message : 'Failed to send test push'}`);
    } finally {
      setTestPushLoading(false);
    }
  };

  useEffect(() => {
    const stored = getMockSession();
    setUser(stored);
    setFullName(stored.name);

    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsub = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (!fbUser) return;
      const base = createUserFromAuth(
        fbUser.email || MOCK_USER.email,
        fbUser.displayName || undefined
      );
      setUser(base);
      setFullName(base.name);

      try {
        await fbUser.getIdToken(true).catch(() => null);
        const me = await apiClient.getMe();
        const synced = createUserFromAuth(me.email, me.full_name, me.id);
        setUser(synced);
        setFullName(me.full_name);
        setPhone(me.phone ?? '');
        setTotalSessions(me.total_sessions);
        setContactsCount(me.contacts_count);
        setLastSessionAt(me.last_session_at ?? null);
        setHasActiveSession(Boolean(me.active_session_id));
        saveMockSession(synced);
        saveCachedStats({
          total_sessions: me.total_sessions,
          contacts_count: me.contacts_count,
          last_session_at: me.last_session_at ?? null,
        });
      } catch {
        // Keep local profile when backend is offline
      }
    });
    return () => unsub();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setStatusMessage('Full name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const updated = await apiClient.updateMe({
        full_name: fullName.trim(),
        phone: phone.trim(),
      });
      const synced = createUserFromAuth(updated.email, updated.full_name);
      setUser(synced);
      saveMockSession(synced);
      setStatusMessage('Profile saved to Himmat.');
    } catch {
      const localUpdated = createUserFromAuth(user.email, fullName.trim());
      setUser(localUpdated);
      saveMockSession(localUpdated);
      setStatusMessage('Profile updated locally.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    await clearPersistedSession();
    router.push('/auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl flex flex-col gap-gutter-xl">
        <section className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-light-on-surface">
            Your Profile
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant">
            Manage your account details and review Himmat PWA protection boundaries.
          </p>
        </section>

        {statusMessage && (
          <div
            role="status"
            className="rounded-md bg-success-tint border border-light-secondary px-gutter-md py-3 font-body text-body-md text-on-success-tint"
          >
            {statusMessage}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-start">
          <Card variant="outlined" className="md:col-span-2 p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
              <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-body text-title-md border border-light-outline-variant">
                {user.initials}
              </div>
              <div className="flex flex-col">
                <span className="font-body text-title-lg text-light-on-surface">{user.name}</span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  {user.email}
                </span>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Full name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Email address
                </span>
                <input
                  type="email"
                  value={user.email}
                  disabled
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-2.5 font-body text-body-md text-light-on-surface-variant"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Phone number (optional)
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full rounded-md border border-light-outline-variant bg-light-surface px-gutter-md py-2.5 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-2 focus:ring-light-primary/30 focus:outline-none"
                />
              </label>

              <div className="pt-gutter-xs">
                <Button type="submit" variant="primary" disabled={isSaving}>
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
                </Button>
              </div>
            </form>
          </Card>

          <div className="flex flex-col gap-gutter-lg">
            <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-8 h-8 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
                  <Shield className="w-4 h-4" />
                </span>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Safety Records
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-3 flex flex-col">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Total Sessions</span>
                  <span className="font-headline text-title-lg font-bold text-light-primary">{totalSessions}</span>
                </div>
                <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-3 flex flex-col">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Trusted Contacts</span>
                  <span className="font-headline text-title-lg font-bold text-light-secondary">{contactsCount}</span>
                </div>
              </div>
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-3 flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Last Activity
                </span>
                <span className="font-body text-body-sm font-semibold text-light-on-surface">
                  {lastSessionAt
                    ? new Date(lastSessionAt).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : 'No sessions yet'}
                </span>
              </div>
              <div className="flex items-center justify-between text-label-sm pt-1 border-t border-light-outline-variant">
                <span className="text-light-on-surface-variant">Protection Status:</span>
                <span className={`font-semibold ${hasActiveSession ? 'text-primary' : 'text-light-on-surface-variant'}`}>
                  {hasActiveSession ? 'Active Session' : 'Standby'}
                </span>
              </div>
            </Card>

            <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-8 h-8 rounded-md bg-pastel-butter text-[#1E1E1E] flex items-center justify-center border-2 border-[#1E1E1E]">
                  <BellRing className="w-4 h-4" />
                </span>
                <h2 className="font-headline text-title-md text-light-on-surface">
                  Push Notifications
                </h2>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Verify high-priority native notifications on your registered Android device.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleTestPush}
                disabled={testPushLoading}
                className="w-full justify-center"
              >
                {testPushLoading ? 'Dispatching Test Alert...' : '🚨 Send Test Push Notification'}
              </Button>
              {testPushResult && (
                <p className="font-body text-label-sm p-2 rounded bg-light-surface-container border border-light-outline-variant">
                  {testPushResult}
                </p>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
