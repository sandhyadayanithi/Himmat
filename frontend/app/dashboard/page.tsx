'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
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

import {
  MOCK_EMERGENCY_CONTACTS,
  MOCK_SAFETY_TIPS,
  MOCK_STATS,
  MOCK_USER,
} from '@/lib/mock-data';
import { clearMockSession, getMockSession } from '@/lib/auth-storage';
import { apiClient } from '@/lib/api-client';

import type {
  EmergencyAlertItem,
  EmergencyContact,
  LocationTelemetry,
  PermissionStatusState,
  RiskEvaluationResult,
  SafetyModeStatus,
  UserProfile,
} from '@/types/hershield';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [safetyStatus, setSafetyStatus] = useState<SafetyModeStatus>('inactive');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sessionId, setSessionId] = useState<string>('session_hershield_demo');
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
  const [locationPermission, setLocationPermission] = useState<PermissionStatusState>('granted');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const watchIdRef = useRef<number | null>(null);

  // D3: Risk Evaluation State
  const [riskEvaluation, setRiskEvaluation] = useState<RiskEvaluationResult | null>({
    session_id: 'session_hershield_demo',
    risk_level: 'LOW',
    risk_score: 0.15,
    recommended_action: 'MONITOR',
    breakdown: {
      acoustic_component: 0.18,
      text_component: 0.12,
      temporal_confirmation_met: false,
      consecutive_high_chunks: 0,
      signals_detected: ['normal_ambient'],
    },
    evaluated_at: new Date().toISOString(),
  });
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // D3: Safety Confirmation & Alerts State
  const [isSafetyCheckOpen, setIsSafetyCheckOpen] = useState<boolean>(false);
  const [activeAlert, setActiveAlert] = useState<EmergencyAlertItem | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>(
    MOCK_EMERGENCY_CONTACTS.map((c) => ({
      ...c,
      notificationStatus: 'DELIVERED',
      fcmToken: `mock_fcm_token_${c.id}`,
    }))
  );

  useEffect(() => {
    setUser(getMockSession());
    // Check browser notification permission
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    } else {
      setNotificationPermission('unsupported');
    }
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
  const startLocationWatch = useCallback(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationPermission('unsupported');
      return;
    }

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
          session_id: sessionId,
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
          session_id: sessionId,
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
  }, [sessionId]);

  // Stop location tracking
  const stopLocationWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof window !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // Request notifications
  const handleRequestNotification = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const res = await Notification.requestPermission();
        setNotificationPermission(res);
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Toggle Safety Mode
  const handleToggleSafetyMode = () => {
    setSafetyStatus((prev) => {
      if (prev === 'inactive') {
        setElapsedSeconds(0);
        const newSessionId = `session_${Date.now()}`;
        setSessionId(newSessionId);
        startLocationWatch();
        return 'active';
      }
      setElapsedSeconds(0);
      stopLocationWatch();
      return 'inactive';
    });
  };

  // Simulate D2 structured voice evidence handoff chunk
  const handleSimulateD2Chunk = async () => {
    setIsEvaluating(true);
    try {
      const d2Payload = {
        contract_version: '1.0',
        session_id: sessionId,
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
        handleTriggerEmergency('AUTOMATIC_VOICE_RISK', 'High sustained distress acoustic/voice confirmation');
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
    await apiClient.respondSafetyCheck({
      session_id: sessionId,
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
    const resp = await apiClient.respondSafetyCheck({
      session_id: sessionId,
      response: 'DURESS',
      pin,
    });
    // Create critical alert
    handleTriggerEmergency('DURESS_TRIGGER', 'Discreet duress code activated during safety check');
  };

  const handleSafetyCheckTimeout = async () => {
    setIsSafetyCheckOpen(false);
    // Non-response policy: Non-response alone is NOT treated as proof of danger!
    const resp = await apiClient.respondSafetyCheck({
      session_id: sessionId,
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
    try {
      const alert = await apiClient.triggerAlert({
        session_id: sessionId,
        severity: 'HIGH',
        trigger_source: triggerSource,
        latitude: location?.latitude,
        longitude: location?.longitude,
        notes,
        idempotency_key: `sos_${sessionId}_${Date.now()}`,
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

      {/* Permission Recovery Banner (when Geolocation or Push is Denied) */}
      <div className="max-w-6xl w-full mx-auto px-gutter-md sm:px-gutter-lg pt-gutter-md">
        <PermissionRecoveryBanner
          locationPermission={locationPermission}
          notificationPermission={notificationPermission}
          onRequestLocation={startLocationWatch}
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
        <WelcomeSection />

        {/* Master Safety Mode Switch & Timer */}
        <SafetyModeCard
          status={safetyStatus}
          elapsedSeconds={elapsedSeconds}
          voiceMonitoring={{
            label: 'Microphone & Acoustic AI',
            detail: isSafetyActive ? 'Active · Continuous acoustic stream' : 'Inactive',
            isMock: true,
            active: isSafetyActive,
          }}
          locationMonitoring={{
            label: 'GPS Geolocation & Maps',
            detail: isSafetyActive
              ? `Live · ±${Math.round(location?.accuracy ?? 15)}m accuracy`
              : 'Standby',
            isMock: false,
            active: isSafetyActive,
          }}
          onToggle={handleToggleSafetyMode}
        />

        {/* Emergency Alert Status Card (Active or Standby SOS trigger) */}
        <EmergencyAlertStatusCard
          activeAlert={activeAlert}
          onResolveAlert={handleResolveAlert}
          onTriggerManualSOS={() => handleTriggerEmergency('MANUAL_SOS', 'User pressed Instant SOS')}
        />

        {/* Two-Column Grid: Multi-Signal Risk Engine & Location Telemetry Map */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
          <RiskMonitoringCard
            evaluation={riskEvaluation}
            isEvaluating={isEvaluating}
            onSimulateD2Chunk={handleSimulateD2Chunk}
          />

          <LocationMapCard
            location={location}
            trail={trail}
            permissionState={locationPermission}
            isTracking={isSafetyActive}
            onRefreshLocation={startLocationWatch}
            onRequestPermission={startLocationWatch}
          />
        </div>

        {/* Quick Status Cards */}
        <section aria-label="Quick status overview">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-stretch">
            {MOCK_STATS.map((stat) => (
              <StatsCard key={stat.id} stat={stat} />
            ))}
          </div>
        </section>

        {/* Trusted Contacts FCM Dashboard & Safety Tips */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg items-start">
          <div className="lg:col-span-2">
            <TrustedContactsDashboard
              contacts={contacts}
              onSendTestPing={handleSendTestPing}
            />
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
        onTimeout={handleSafetyCheckTimeout}
      />
    </div>
  );
}
