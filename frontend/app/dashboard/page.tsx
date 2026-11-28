'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, X } from 'lucide-react';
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
import { clearMockSession, getMockSession } from '@/lib/auth-storage';
import type { SafetyModeStatus, UserProfile } from '@/types/hershield';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [safetyStatus, setSafetyStatus] = useState<SafetyModeStatus>('inactive');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [comingSoonFeature, setComingSoonFeature] = useState<string | null>(null);

  useEffect(() => {
    setUser(getMockSession());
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

  const handleToggleSafetyMode = () => {
    setSafetyStatus((prev) => {
      if (prev === 'inactive') {
        setElapsedSeconds(0);
        return 'active';
      }
      setElapsedSeconds(0);
      return 'inactive';
    });
  };

  const handleLogout = () => {
    clearMockSession();
    router.push('/auth');
  };

  const isSafetyActive = safetyStatus === 'active';

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <Header
        user={user}
        onLogout={handleLogout}
        onComingSoon={(feature) => setComingSoonFeature(feature)}
      />

      {/* Coming Soon Toast */}
      {comingSoonFeature && (
        <div className="max-w-6xl w-full mx-auto px-gutter-md sm:px-gutter-lg pt-gutter-md">
          <div
            role="status"
            className="rounded-md bg-light-primary-container border border-light-outline-variant px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <Sparkles
                className="w-4 h-4 text-light-on-primary-container shrink-0"
                aria-hidden="true"
              />
              <p className="font-body text-body-md text-light-on-primary-container">
                {comingSoonFeature} is coming soon in the next release.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComingSoonFeature(null)}
              aria-label="Dismiss notice"
              className="text-light-on-primary-container hover:opacity-70 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main Dashboard Content */}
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
            detail: 'Active · Simulated route check',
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
            {MOCK_STATS.map((stat) => (
              <StatsCard key={stat.id} stat={stat} />
            ))}
          </div>
        </section>

        {/* Emergency Contacts Preview & Safety Information */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          <EmergencyContacts
            contacts={MOCK_EMERGENCY_CONTACTS}
            onManageContacts={() => setComingSoonFeature('Manage Contacts')}
          />
          <SafetyTips tips={MOCK_SAFETY_TIPS} />
        </div>
      </main>
    </div>
  );
}
