'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { Sparkles, X } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { WelcomeSection } from '@/components/dashboard/WelcomeSection';
import { SafetyModeCard } from '@/components/dashboard/SafetyModeCard';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { SafetyTips } from '@/components/dashboard/SafetyTips';
import { LocationMapCard } from '@/components/dashboard/LocationMapCard';
import { RiskMonitoringCard } from '@/components/dashboard/RiskMonitoringCard';
import { DiscreetSafetyCheckModal } from '@/components/dashboard/DiscreetSafetyCheckModal';
import { EmergencyAlertStatusCard } from '@/components/dashboard/EmergencyAlertStatusCard';
import { TrustedContactsDashboard } from '@/components/dashboard/TrustedContactsDashboard';
import { PermissionRecoveryBanner } from '@/components/dashboard/PermissionRecoveryBanner';
import { VoiceModuleContainer } from '@/features/voice-intelligence/components/VoiceModuleContainer';
import type { VoiceAnalyzeResponse } from '@/features/voice-intelligence/types/voice';
import {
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
import { pushNotificationService } from '@/lib/push-notification-service';
import {
  clearPersistedSession,
  loadPersistedSession,
  savePersistedSession,
} from '@/lib/session-db';

import type {
  DashboardStat,
  EmergencyAlertItem,
  EmergencyContact,
  LocationTelemetry,
  PermissionStatusState,
  RiskEvaluationResult,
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
    notificationStatus: 'DELIVERED',
    fcmToken: `fcm_token_${c.id}`,
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [stats, setStats] = useState<DashboardStat[]>(MOCK_STATS);
  const [safetyStatus, setSafetyStatus] = useState<SafetyModeStatus>('inactive');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [comingSoonFeature, setComingSoonFeature] = useState<string | null>(null);

  // D3: Geolocation State
  const [location, setLocation] = useState<LocationTelemetry | null>({
    latitude: 28.6139,
    longitude: 77.2090,
    accuracy: 12.0,
    altitude: 216.0,
    speed: 0.0,
    heading: null,
    battery_level: 0.92,
    timestamp: new Date().toISOString(),
  });
  const [trail, setTrail] = useState<LocationTelemetry[]>([]);
  const [locationPermission, setLocationPermission] = useState<PermissionStatusState>('prompt');
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const watchIdRef = useRef<number | null>(null);

  // D3: Risk Evaluation State (starts at null -> 0/100 until Safety Mode is active & chunks arrive)
  const [riskEvaluation, setRiskEvaluation] = useState<RiskEvaluationResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // D3: Safety Confirmation & Alerts State
  const [isSafetyCheckOpen, setIsSafetyCheckOpen] = useState<boolean>(false);
  const [activeAlert, setActiveAlert] = useState<EmergencyAlertItem | null>(null);

  // Recover persisted active session from IndexedDB on mount
  useEffect(() => {
    setUser(getMockSession());

    // Check browser notification permission
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    } else {
      setNotificationPermission('unsupported');
    }

    // Check geolocation permission state without prompt
    let permStatus: PermissionStatus | null = null;
    const handlePermChange = () => {
      try {
        if (permStatus?.state) {
          setLocationPermission(permStatus.state as PermissionStatusState);
        }
      } catch {
        // Safe fallback
      }
    };

    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          permStatus = status;
          setLocationPermission(status.state as PermissionStatusState);
          if (status.addEventListener) {
            status.addEventListener('change', handlePermChange);
          } else {
            status.onchange = handlePermChange;
          }
        })
        .catch(() => {
          setLocationPermission('prompt');
        });
    } else {
      setLocationPermission('prompt');
    }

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

    return () => {
      if (permStatus) {
        if (permStatus.removeEventListener) {
          permStatus.removeEventListener('change', handlePermChange);
        } else {
          permStatus.onchange = null;
        }
      }
    };
  }, []);

  // Sync authenticated Firebase user + backend profile/contacts/sessions
  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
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
        setContacts(apiContacts.map(mapApiContact));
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

  // Timer for active safety session
  useEffect(() => {
    if (safetyStatus !== 'active') return;

    const intervalId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [safetyStatus]);

  // Request browser location permission and start tracking
  const startLocationWatch = useCallback((currentSessionId?: string) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationPermission('unsupported');
      return;
    }

    const sessId = currentSessionId || activeSessionId || 'session_hershield_demo';

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationPermission('granted');
        const telemetry: LocationTelemetry = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          timestamp: new Date().toISOString(),
        };
        setLocation(telemetry);
        setTrail((prev) => [...prev.slice(-40), telemetry]);

        // Transmit to backend
        apiClient.updateLocation({
          session_id: sessId,
          latitude: telemetry.latitude,
          longitude: telemetry.longitude,
          accuracy: telemetry.accuracy,
          altitude: telemetry.altitude,
          speed: telemetry.speed,
          heading: telemetry.heading,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermission('denied');
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const telemetry: LocationTelemetry = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          speed: pos.coords.speed,
          heading: pos.coords.heading,
          timestamp: new Date().toISOString(),
        };
        setLocation(telemetry);
        setTrail((prev) => [...prev.slice(-40), telemetry]);

        apiClient.updateLocation({
          session_id: sessId,
          latitude: telemetry.latitude,
          longitude: telemetry.longitude,
          accuracy: telemetry.accuracy,
          altitude: telemetry.altitude,
          speed: telemetry.speed,
          heading: telemetry.heading,
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  }, [activeSessionId]);

  // Stop location tracking
  const stopLocationWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof window !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // Request Appwrite push notifications via abstraction
  const handleRequestNotification = async () => {
    try {
      const state = await pushNotificationService.requestPermission();
      if (state === 'granted') {
        setNotificationPermission('granted');
        await pushNotificationService.registerSubscription(user?.id);
      } else if (state === 'denied') {
        setNotificationPermission('denied');
      } else {
        setNotificationPermission('default');
      }
    } catch (e) {
      console.error('Failed to request notification permission:', e);
    }
  };

  // Toggle Safety Mode (combining D1 session persistence and D3 location & risk)
  const handleToggleSafetyMode = async () => {
    if (safetyStatus === 'inactive') {
      const nowIso = new Date().toISOString();
      let sessionId = `session_${Date.now()}`;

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
      startLocationWatch(sessionId);

      await savePersistedSession({
        sessionId,
        status: 'active',
        startedAt: nowIso,
        endedAt: null,
        voiceMonitoringState: 'mock_active',
        locationMonitoringState: 'active',
        updatedAt: nowIso,
      });
    } else {
      if (activeSessionId && !activeSessionId.startsWith('session_')) {
        try {
          await apiClient.updateSession(activeSessionId, 'stopped');
        } catch {
          // Proceed with local stop
        }
      }

      stopLocationWatch();
      setActiveSessionId(null);
      setSafetyStatus('inactive');
      setElapsedSeconds(0);
      setRiskEvaluation(null);
      await clearPersistedSession();
    }
  };

  // Automatically evaluate each live D2 voice chunk through D3 Risk Engine
  const handleVoiceAnalysisComplete = useCallback(
    async (res: VoiceAnalyzeResponse) => {
      setIsEvaluating(true);
      const currSess = res.session_id || activeSessionId || 'session_hershield_demo';
      try {
        const category = res.text_analysis?.category || res.context_category || 'UNKNOWN';
        const confidence = res.text_analysis?.confidence ?? res.analysis_confidence ?? 0.5;
        const categoryRiskBase: Record<string, number> = {
          NORMAL_CONVERSATION: 0.05,
          ASSERTIVE_BOUNDARY: 0.35,
          VERBAL_CONFLICT: 0.55,
          POSSIBLE_THREAT: 0.78,
          POSSIBLE_DISTRESS: 0.85,
          UNKNOWN: 0.1,
        };
        const textScore =
          res.text_analysis?.distress_score ??
          res.text_distress_score ??
          (categoryRiskBase[category] ?? 0.1) * Math.max(0.5, confidence);

        const rms = res.acoustic_analysis?.features?.rms_energy ?? 0;
        const acousticScore =
          res.acoustic_analysis?.distress_score ??
          res.acoustic_distress_score ??
          Math.min(1.0, Math.max(0.0, rms * 4.0));

        const d2Payload = {
          contract_version: '1.0',
          session_id: currSess,
          chunk_id: `chunk_${Date.now().toString(36)}`,
          timestamp: res.timestamp,
          audio_duration_seconds: res.acoustic_analysis?.features?.speech_duration ?? 5.0,
          processing_status: res.processing_status,
          transcription: {
            status: res.transcript ? 'completed' : 'empty',
            transcript: res.transcript,
            detected_language: res.detected_language,
          },
          text_analysis: {
            status: 'completed',
            text_distress_score: Number(textScore.toFixed(2)),
            context_category: category,
            classification_label: category.toLowerCase(),
            confidence,
          },
          acoustic_analysis: {
            status: 'completed',
            acoustic_distress_score: Number(acousticScore.toFixed(2)),
            features: res.acoustic_analysis?.features ?? {},
          },
        };

        const result = await apiClient.evaluateRisk(d2Payload);
        setRiskEvaluation(result);

        if (result.recommended_action === 'SAFETY_CHECK') {
          setIsSafetyCheckOpen(true);
        } else if (result.recommended_action === 'EMERGENCY_ALERT') {
          handleTriggerEmergency(
            'AUTOMATIC_VOICE_RISK',
            'High sustained distress acoustic/voice confirmation'
          );
        }
      } catch (err) {
        console.error('Failed to evaluate live D2 voice evidence:', err);
      } finally {
        setIsEvaluating(false);
      }
    },
    [activeSessionId]
  );

  // Simulate D2 structured voice evidence handoff chunk
  const handleSimulateD2Chunk = async () => {
    setIsEvaluating(true);
    const currSess = activeSessionId || 'session_hershield_demo';
    try {
      const d2Payload = {
        contract_version: '1.0',
        session_id: currSess,
        chunk_id: `chunk_${Date.now().toString(36)}`,
        chunk_index: 2,
        timestamp: new Date().toISOString(),
        audio_duration_seconds: 9.5,
        processing_status: 'partial',
        transcription: {
          status: 'failed',
          transcript: null,
          detected_language: null,
          language_confidence: null,
          stt_provider: 'wispr',
          transcription_confidence: null,
        },
        text_analysis: {
          status: 'skipped',
          text_distress_score: null,
          context_category: 'insufficient_text',
          classification_label: null,
          confidence: null,
          supporting_phrases: [],
        },
        acoustic_analysis: {
          status: 'completed',
          acoustic_distress_score: 0.76,
          classification_label: 'possible_distress',
          confidence: 0.81,
          features: {
            pitch_mean_hz: 278.5,
            pitch_variability: 0.79,
            energy_mean: 0.84,
            energy_variability: 0.72,
            speech_rate_wpm: null,
            voice_instability: 0.75,
            speech_detected: true,
            speech_duration_seconds: 8.1,
            pause_frequency: null,
          },
          supporting_features: [
            'high_pitch_variability',
            'irregular_energy_pattern',
          ],
        },
        analysis_confidence: null,
        processing_metadata: {
          stt_model: 'wispr',
          nlp_model: 'indicbert',
          acoustic_model: 'baseline_v1',
          processing_time_ms: 850,
        },
        errors: [
          {
            component: 'stt',
            error_code: 'PROVIDER_UNAVAILABLE',
            message: 'Speech transcription unavailable',
          },
          {
            component: 'nlp',
            error_code: 'DEPENDENCY_UNAVAILABLE',
            message: 'NLP skipped because transcription was unavailable',
          },
        ],
      };

      const result = await apiClient.evaluateRisk(d2Payload);
      setRiskEvaluation(result);

      // Graduated Escalation: If recommended action is SAFETY_CHECK, open discreet confirmation
      if (result.recommended_action === 'SAFETY_CHECK') {
        setIsSafetyCheckOpen(true);
      } else if (result.recommended_action === 'EMERGENCY_ALERT') {
        handleTriggerEmergency(
          'AUTOMATIC_VOICE_RISK',
          'High sustained distress acoustic/voice confirmation'
        );
      }
    } catch (err) {
      console.error('Failed to evaluate D2 evidence:', err);
    } finally {
      setIsEvaluating(false);
    }
  };

  // Safety Confirmation Handlers
  const handleConfirmSafe = async (pin?: string) => {
    setIsSafetyCheckOpen(false);
    const currSess = activeSessionId || 'session_hershield_demo';
    await apiClient.respondSafetyCheck({
      session_id: currSess,
      response: 'SAFE',
      pin,
    });
    setRiskEvaluation((prev) =>
      prev
        ? {
            ...prev,
            risk_level: 'LOW',
            risk_score: 0.12,
            recommended_action: 'MONITOR',
          }
        : null
    );
  };

  const handleTriggerDuress = async (pin?: string) => {
    setIsSafetyCheckOpen(false);
    const currSess = activeSessionId || 'session_hershield_demo';
    await apiClient.respondSafetyCheck({
      session_id: currSess,
      response: 'DURESS',
      pin,
    });
    handleTriggerEmergency(
      'DURESS_TRIGGER',
      'Discreet duress code activated during safety check'
    );
  };

  const handleSafetyCheckTimeout = async () => {
    setIsSafetyCheckOpen(false);
    const currSess = activeSessionId || 'session_hershield_demo';
    // Non-response policy: Non-response alone is NOT treated as proof of danger!
    await apiClient.respondSafetyCheck({
      session_id: currSess,
      response: 'TIMEOUT',
    });
    setComingSoonFeature(
      'Notice: Check-in was missed. Elevated monitoring active without false emergency dispatch.'
    );
  };

  // Emergency Alert Triggers
  const handleTriggerEmergency = async (
    triggerSource: string = 'MANUAL_SOS',
    notes: string = 'Manual SOS button activated'
  ) => {
    const currSess = activeSessionId || 'session_hershield_demo';
    try {
      const alert = await apiClient.triggerAlert({
        session_id: currSess,
        severity: 'HIGH',
        trigger_source: triggerSource,
        latitude: location?.latitude,
        longitude: location?.longitude,
        notes,
        idempotency_key: `sos_${currSess}_${Date.now()}`,
      });
      setActiveAlert(alert);
      setRiskEvaluation((prev) =>
        prev
          ? {
              ...prev,
              risk_level: 'HIGH',
              risk_score: 0.95,
              recommended_action: 'EMERGENCY_ALERT',
            }
          : null
      );
    } catch (err) {
      console.error('Failed to trigger alert:', err);
    }
  };

  const handleResolveAlert = async (alertId: string, notes?: string) => {
    await apiClient.resolveAlert(alertId, notes || 'User confirmed safe');
    setActiveAlert(null);
    setRiskEvaluation((prev) =>
      prev
        ? {
            ...prev,
            risk_level: 'LOW',
            risk_score: 0.15,
            recommended_action: 'MONITOR',
          }
        : null
    );
  };

  const handleSendTestPing = (contactId: string) => {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? { ...c, notificationStatus: 'DELIVERED', lastPingAt: new Date().toISOString() }
          : c
      )
    );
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
      <Header
        user={user}
        onLogout={handleLogout}
      />

      {/* Permission Recovery Banner (when Geolocation or Push is Denied) */}
      <div className="max-w-6xl w-full mx-auto px-gutter-md sm:px-gutter-lg pt-gutter-md">
        <PermissionRecoveryBanner
          locationPermission={locationPermission}
          notificationPermission={notificationPermission}
          onRequestLocation={() => startLocationWatch()}
          onRequestNotification={handleRequestNotification}
        />
      </div>

      {/* Notice / Toast */}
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
                {comingSoonFeature}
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
        {/* 1. Header & Welcome section */}
        <WelcomeSection />

        {/* 2. Safety Mode activation card */}
        <SafetyModeCard
          status={safetyStatus}
          elapsedSeconds={elapsedSeconds}
          voiceMonitoring={{
            label: 'Microphone',
            detail: isSafetyActive
              ? 'Active · Live 5s Whisper + IndicBERT check (D2)'
              : 'Standby · Voice analysis ready',
            isMock: false,
            active: isSafetyActive,
          }}
          locationMonitoring={{
            label: 'GPS Geolocation & OpenStreetMap',
            detail: isSafetyActive
              ? `Live · ±${Math.round(location?.accuracy ?? 15)}m accuracy (D3)`
              : 'Standby · Ready to track',
            isMock: false,
            active: isSafetyActive,
          }}
          onToggle={handleToggleSafetyMode}
        />

        {/* D2 Real-Time Voice Intelligence Engine */}
        <VoiceModuleContainer
          isSafetyActive={isSafetyActive}
          sessionId={activeSessionId || 'session_hershield_demo'}
          onAnalysisComplete={handleVoiceAnalysisComplete}
        />

        {/* 3. Live Monitoring & Risk Status */}
        <RiskMonitoringCard
          evaluation={riskEvaluation}
          isEvaluating={isEvaluating}
          isMonitoring={isSafetyActive}
          onSimulateD2Chunk={handleSimulateD2Chunk}
        />

        {/* 4. Current Location & OpenStreetMap */}
        <LocationMapCard
          location={location}
          trail={trail}
          permissionState={locationPermission}
          isTracking={isSafetyActive}
          onRefreshLocation={() => startLocationWatch()}
          onRequestPermission={() => startLocationWatch()}
        />

        {/* 5. Emergency Alert Status */}
        <EmergencyAlertStatusCard
          activeAlert={activeAlert}
          onResolveAlert={handleResolveAlert}
          onTriggerManualSOS={() => handleTriggerEmergency('MANUAL_SOS', 'Manual SOS button clicked')}
        />

        {/* 6. Trusted Contacts & Notification Status */}
        <TrustedContactsDashboard
          contacts={contacts}
          onSendTestPing={handleSendTestPing}
        />

        {/* 7. Quick Status Cards and Safety Tips */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          <div className="lg:col-span-2">
            <section aria-label="Quick status overview">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
                {stats.map((stat) => (
                  <StatsCard key={stat.id} stat={stat} />
                ))}
              </div>
            </section>
          </div>
          <SafetyTips tips={MOCK_SAFETY_TIPS} />
        </div>
      </main>

      {/* Discreet Safety Confirmation Modal (Safety Check-in) */}
      <DiscreetSafetyCheckModal
        isOpen={isSafetyCheckOpen}
        timeoutSeconds={45}
        onConfirmSafe={handleConfirmSafe}
        onTriggerDuress={handleTriggerDuress}
        onRequestHelp={() => {
          setIsSafetyCheckOpen(false);
          handleTriggerEmergency('SAFETY_CHECK_TIMEOUT', 'User requested assistance during safety check');
        }}
        onManualSOS={() => {
          setIsSafetyCheckOpen(false);
          handleTriggerEmergency('MANUAL_SOS', 'Direct manual SOS triggered from safety check-in');
        }}
        onTimeout={handleSafetyCheckTimeout}
      />
    </div>
  );
}
