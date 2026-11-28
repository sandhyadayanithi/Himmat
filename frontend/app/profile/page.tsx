'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { ShieldCheck, UserCheck } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MOCK_USER } from '@/lib/mock-data';
import {
  clearMockSession,
  createUserFromAuth,
  getMockSession,
  saveMockSession,
} from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient } from '@/lib/api-client';
import { clearPersistedSession } from '@/lib/session-db';
import type { UserProfile } from '@/types/hershield';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [fullName, setFullName] = useState(MOCK_USER.name);
  const [phone, setPhone] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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
        const me = await apiClient.getMe();
        const synced = createUserFromAuth(me.email, me.full_name);
        setUser(synced);
        setFullName(me.full_name);
        setPhone(me.phone ?? '');
        saveMockSession(synced);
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
      setStatusMessage('Profile saved to HERShield.');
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
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth).catch(() => undefined);
    clearMockSession();
    await clearPersistedSession();
    router.push('/auth');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl flex flex-col gap-gutter-xl">
        <section className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-light-on-surface">
            Your Profile
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant">
            Manage your account details and review HERShield PWA protection boundaries.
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

          <Card variant="filled" className="p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2 className="font-body text-title-lg text-light-on-primary-container">
                PWA &amp; Privacy
              </h2>
            </div>
            <p className="font-body text-body-md text-light-on-surface text-pretty">
              Active Safety Sessions are saved in IndexedDB for safe recovery if your browser
              reloads.
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              HERShield never records audio indefinitely in the background. Voice monitoring is a
              session-scoped interface for the voice module.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
