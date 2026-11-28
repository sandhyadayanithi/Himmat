'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Header } from '@/components/layout/Header';
import { WelcomeSection } from '@/components/dashboard/WelcomeSection';
import { SafetyModeCard } from '@/components/dashboard/SafetyModeCard';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { EmergencyContacts } from '@/components/dashboard/EmergencyContacts';
import { SafetyTips } from '@/components/dashboard/SafetyTips';
import { VoiceModuleContainer } from '@/features/voice-intelligence/components/VoiceModuleContainer';
import {
  MOCK_EMERGENCY_CONTACTS,
  MOCK_SAFETY_TIPS,
  MOCK_STATS,
  MOCK_USER,
} from '@/lib/mock-data';
import {
  clearMockSession,
  createUserFromAuth,
  getMockSession,
  saveMockSession,
} from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiContact } from '@/lib/api-client';
import {
  clearPersistedSession,
  loadPersistedSession,
  savePersistedSession,
} from '@/lib/session-db';
import type {
  DashboardStat,
  EmergencyContact,
  SafetyModeStatus,
  UserProfile,
} from '@/types/hershield';

function mapApiContact(c: ApiContact, index: number): EmergencyContact {
  const parts = c.name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : c.name.slice(0, 2).toUpperCase();
  const tones: EmergencyContact['avatarTone'][] = ['primary', 'secondary', 'neutral'];
  return {
    id: c.id,
    name: c.name,
    relationship: c.relationship_type,
    phone: c.phone,
    initials,
    avatarTone: c.is_primary ? 'primary' : tones[index % tones.length],
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [contacts, setContacts] = useState<EmergencyContact[]>(MOCK_EMERGENCY_CONTACTS);
  const [stats, setStats] = useState<DashboardStat[]>(MOCK_STATS);
  const [safetyStatus, setSafetyStatus] = useState<SafetyModeStatus>('inactive');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Recover persisted active session from IndexedDB on mount
  useEffect(() => {
    setUser(getMockSession());

    loadPersistedSession()
      .then((saved) => {
        if (saved && saved.status === 'active' && saved.startedAt) {
          const startedMs = Date.parse(saved.startedAt);
          const recoveredSeconds = Number.isNaN(startedMs)
            ? 0
            : Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
          setActiveSessionId(saved.sessionId);
          setSafetyStatus('active');
          setElapsedSeconds(recoveredSeconds);
        }
      })
      .catch(() => undefined);
  }, []);

  // Sync authenticated Firebase user + backend profile/contacts/sessions
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) return;

      const profile = createUserFromAuth(
        firebaseUser.email || MOCK_USER.email,
        firebaseUser.displayName || undefined
      );
      setUser(profile);
      saveMockSession(profile);

      try {
        const [me, apiContacts, apiSessions] = await Promise.all([
          apiClient.getMe(),
          apiClient.listContacts(),
          apiClient.listSessions(),
        ]);

        setUser(createUserFromAuth(me.email, me.full_name));
        if (apiContacts.length > 0) {
          setContacts(apiContacts.map(mapApiContact));
        }
        setStats([
          {
            id: 'sessions',
            label: 'Safety Sessions',
            value: `${me.total_sessions} total sessions`,
            icon: 'shield',
            tone: 'primary',
          },
          {
            id: 'contacts',
            label: 'Emergency Contacts',
            value: `${me.contacts_count} trusted contacts`,
            icon: 'users',
            tone: 'secondary',
          },
          MOCK_STATS[2],
        ]);

        const running = apiSessions.find((s) => s.status === 'active');
        if (running && running.started_at) {
          const startedMs = Date.parse(running.started_at);
          setActiveSessionId(running.session_id);
          setSafetyStatus('active');
          setElapsedSeconds(
            Number.isNaN(startedMs)
              ? 0
              : Math.max(0, Math.floor((Date.now() - startedMs) / 1000))
          );
          await savePersistedSession({
            sessionId: running.session_id,
            status: 'active',
            startedAt: running.started_at,
            endedAt: null,
            voiceMonitoringState: running.voice_monitoring_state,
            locationMonitoringState: running.location_monitoring_state,
            updatedAt: running.updated_at,
          });
        }
      } catch {
        // Keep local/mock state when backend is unavailable
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (safetyStatus !== 'active') return;

    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [safetyStatus]);

  const handleToggleSafetyMode = async () => {
    if (safetyStatus === 'inactive') {
      const nowIso = new Date().toISOString();
      let sessionId = `local_${Date.now()}`;

      try {
        const created = await apiClient.createSession(false);
        const activated = await apiClient.updateSession(created.session_id, 'active');
        sessionId = activated.session_id;
      } catch {
        // Fallback to local session ID when offline
      }

      setActiveSessionId(sessionId);
      setElapsedSeconds(0);
      setSafetyStatus('active');
      await savePersistedSession({
        sessionId,
        status: 'active',
        startedAt: nowIso,
        endedAt: null,
        voiceMonitoringState: 'mock_active',
        locationMonitoringState: 'mock_active',
        updatedAt: nowIso,
      });
    } else {
      if (activeSessionId && !activeSessionId.startsWith('local_')) {
        try {
          await apiClient.updateSession(activeSessionId, 'stopped');
        } catch {
          // Proceed with local stop
        }
      }

      setActiveSessionId(null);
      setSafetyStatus('inactive');
      setElapsedSeconds(0);
      await clearPersistedSession();
    }
  };

  const handleLogout = async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth).catch(() => undefined);
    }
    clearMockSession();
    await clearPersistedSession();
    router.push('/auth');
  };

  const isSafetyActive = safetyStatus === 'active';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <Header user={user} onLogout={handleLogout} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-lg sm:py-gutter-xl flex flex-col gap-gutter-xl">
        <WelcomeSection />

        <SafetyModeCard
          status={safetyStatus}
          elapsedSeconds={elapsedSeconds}
          voiceMonitoring={{
            label: 'Microphone',
            detail: isSafetyActive ? 'Active · D2 Voice Pipeline Monitoring' : 'Standby · Activated with Safety Mode',
            isMock: false,
            active: isSafetyActive,
          }}
          locationMonitoring={{
            label: 'Location',
            detail: 'Active · Simulated route check (D3 interface)',
            isMock: true,
            active: isSafetyActive,
          }}
          onToggle={handleToggleSafetyMode}
        />

        {/* D2 Voice Intelligence Module Integration */}
        <VoiceModuleContainer
          isSafetyActive={isSafetyActive}
          sessionId={`session_${user?.id || 'd1'}_${elapsedSeconds > 0 ? 'active' : 'idle'}`}
        />

        {/* Quick Status Cards */}
        <section aria-label="Quick status overview">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
            {stats.map((stat) => (
              <StatsCard key={stat.id} stat={stat} />
            ))}
          </div>
        </section>

        {/* Emergency Contacts Preview & Safety Information */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          <EmergencyContacts contacts={contacts} />
          <SafetyTips tips={MOCK_SAFETY_TIPS} />
        </div>
      </main>
    </div>
  );
}
