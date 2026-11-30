'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { AlertTriangle, BellRing, CheckCircle2, ExternalLink, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import {
  HIMMAT_SAFETY_STATE_EVENT,
  HIMMAT_SAFETY_TOGGLE_EVENT,
  HIMMAT_SOS_TRIGGER_EVENT,
} from '@/components/layout/FloatingSafetyDock';
import { WelcomeSection } from '@/components/dashboard/WelcomeSection';
import { SafetyModeCard } from '@/components/dashboard/SafetyModeCard';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { SafetyTips } from '@/components/dashboard/SafetyTips';
import { LocationMapCard, type GpsStatusState } from '@/components/dashboard/LocationMapCard';
import { RiskMonitoringCard } from '@/components/dashboard/RiskMonitoringCard';
import { EmergencyAlertStatusCard } from '@/components/dashboard/EmergencyAlertStatusCard';
import { PermissionRecoveryBanner } from '@/components/dashboard/PermissionRecoveryBanner';
import { VoiceModuleContainer } from '@/features/voice-intelligence/components/VoiceModuleContainer';
import type { VoiceAnalyzeResponse } from '@/features/voice-intelligence/types/voice';
import {
  MOCK_SAFETY_TIPS,
  MOCK_STATS,
  MOCK_USER,
} from '@/lib/mock-data';
import { logoutUser } from '@/lib/auth-service';
import {
  clearMockSession,
  createUserFromAuth,
  getMockSession,
  saveMockSession,
} from '@/lib/auth-storage';
import { getFirebaseAuth } from '@/lib/firebase';
import { apiClient, type ApiContact } from '@/lib/api-client';
import {
  HIMMAT_INCOMING_PUSH_EVENT,
  pushNotificationService,
} from '@/lib/push-notification-service';
import { HIMMAT_ALERTS_UPDATED_EVENT } from '@/lib/use-incoming-alerts';
import {
  clearPersistedSession,
  loadCachedStats,
  loadPersistedSession,
  saveCachedStats,
  savePersistedSession,
} from '@/lib/session-db';
import { formatLocalTime } from '@/lib/time';
import {
  haversineDistanceMeters,
  isValidCoordinates,
  loadPersistedLocation,
  savePersistedLocation,
} from '@/lib/location-storage';
import { reverseGeocodeDetailed } from '@/lib/geocoding';

import type {
  DashboardStat,
  EmergencyAlertItem,
  EmergencyContact,
  IncomingAlertItem,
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
    notificationStatus: 'CREATED',
    fcmToken: `fcm_token_${c.id}`,
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile>(MOCK_USER);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [stats, setStats] = useState<DashboardStat[]>(() => {
    const cached = typeof window !== 'undefined' ? loadCachedStats() : null;
    if (cached) {
      return [
        {
          id: 'sessions',
          label: 'Safety Sessions',
          value: `${cached.total_sessions} total ${cached.total_sessions === 1 ? 'session' : 'sessions'}`,
          icon: 'shield',
          tone: 'primary',
        },
        {
          id: 'contacts',
          label: 'Emergency Contacts',
          value: `${cached.contacts_count} trusted ${cached.contacts_count === 1 ? 'contact' : 'contacts'}`,
          icon: 'users',
          tone: 'secondary',
        },
        {
          id: 'last-check',
          label: 'Last Safety Check',
          value: cached.last_session_at
            ? new Date(cached.last_session_at).toLocaleString('en-IN', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })
            : 'No checks yet',
          icon: 'check',
          tone: 'success',
        },
      ];
    }
    return MOCK_STATS;
  });
  const [safetyStatus, setSafetyStatus] = useState<SafetyModeStatus>('inactive');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [comingSoonFeature, setComingSoonFeature] = useState<string | null>(null);

  // D3: Geolocation & Identified Address State (no hardcoded coordinates)
  const [location, setLocation] = useState<LocationTelemetry | null>(null);
  const [trail, setTrail] = useState<LocationTelemetry[]>([]);
  const [locationPermission, setLocationPermission] = useState<PermissionStatusState>('prompt');
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(false);
  const [gpsStatus, setGpsStatus] = useState<GpsStatusState>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [identifiedAddress, setIdentifiedAddress] = useState<string | null>(null);
  const [addressUpdatedAt, setAddressUpdatedAt] = useState<string | null>(null);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const [geocodingError, setGeocodingError] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const watchIdRef = useRef<number | null>(null);
  const isGeocodingRef = useRef<boolean>(false);
  const lastGeocodedRef = useRef<{
    latitude: number;
    longitude: number;
    timestampMs: number;
  } | null>(null);
  const locationSnapshotRef = useRef<{
    location: LocationTelemetry | null;
    trail: LocationTelemetry[];
    identifiedAddress: string | null;
    addressUpdatedAt: string | null;
  }>({
    location: null,
    trail: [],
    identifiedAddress: null,
    addressUpdatedAt: null,
  });

  // D3: Risk Evaluation State (starts at null -> 0/100 until Safety Mode is active & chunks arrive)
  const [riskEvaluation, setRiskEvaluation] = useState<RiskEvaluationResult | null>(null);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // D3: Alerts & Top-level Notification State
  const ALERT_CARD_TTL_MS = 120_000;
  const ALERT_BANNER_STORAGE_KEY = 'hershield_active_alert_banner';
  const [activeAlert, setActiveAlert] = useState<EmergencyAlertItem | null>(null);
  const [incomingAlerts, setIncomingAlerts] = useState<IncomingAlertItem[]>([]);
  const [dismissedBannerAlertIds, setDismissedBannerAlertIds] = useState<string[]>([]);
  const [alertExpiresAt, setAlertExpiresAt] = useState<number | null>(null);
  const [alertRemainingSeconds, setAlertRemainingSeconds] = useState<number | null>(null);
  const [topNotification, setTopNotification] = useState<{
    message: string;
    tone: 'success' | 'error' | 'warning';
  } | null>(null);

  // Persist 2-minute dashboard card visibility across navigation without cancelling SOS
  useEffect(() => {
    if (!activeAlert || activeAlert.status === 'RESOLVED' || !alertExpiresAt) {
      setAlertRemainingSeconds(null);
      return;
    }

    const updateRemaining = () => {
      const remainingMs = alertExpiresAt - Date.now();
      if (remainingMs <= 0) {
        setAlertRemainingSeconds(0);
        setActiveAlert(null);
        setAlertExpiresAt(null);
      } else {
        setAlertRemainingSeconds(Math.ceil(remainingMs / 1000));
      }
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [activeAlert, alertExpiresAt]);

  // Poll backend for active alert lifecycle updates (UNACKNOWLEDGED -> ACKNOWLEDGED, contact responses)
  useEffect(() => {
    if (!activeAlert || activeAlert.status === 'RESOLVED') return;

    const pollActiveAlert = async () => {
      try {
        const res = await apiClient.listMyAlerts(5);
        const updated = (res.alerts || []).find((a) => a.alert_id === activeAlert.alert_id);
        if (!updated) return;

        const prevJson = JSON.stringify({
          status: activeAlert.status,
          notifs: (activeAlert.notifications || []).map((n) => ({ s: n.status, a: n.acknowledged_at })),
        });
        const nextJson = JSON.stringify({
          status: updated.status,
          notifs: (updated.notifications || []).map((n) => ({ s: n.status, a: n.acknowledged_at })),
        });
        if (prevJson !== nextJson) {
          setActiveAlert(updated);
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    const pollTimer = setInterval(pollActiveAlert, 4000);
    window.addEventListener(HIMMAT_ALERTS_UPDATED_EVENT, pollActiveAlert);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener(HIMMAT_ALERTS_UPDATED_EVENT, pollActiveAlert);
    };
  }, [activeAlert]);

  // Refresh incoming emergency alerts when a foreground push arrives, alerts are updated, or periodically
  useEffect(() => {
    const refreshIncoming = () => {
      void apiClient
        .listIncomingAlerts(20)
        .then((res) => setIncomingAlerts(res.alerts || []))
        .catch(() => undefined);
    };

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshIncoming();
      }
    };

    window.addEventListener(HIMMAT_INCOMING_PUSH_EVENT, refreshIncoming);
    window.addEventListener(HIMMAT_ALERTS_UPDATED_EVENT, refreshIncoming);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshIncoming();
      }
    }, 10000);

    return () => {
      window.removeEventListener(HIMMAT_INCOMING_PUSH_EVENT, refreshIncoming);
      window.removeEventListener(HIMMAT_ALERTS_UPDATED_EVENT, refreshIncoming);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!topNotification) return;
    const timer = setTimeout(() => {
      setTopNotification(null);
    }, 10000);
    return () => clearTimeout(timer);
  }, [topNotification]);

  // Recover persisted active session & last known location on mount
  useEffect(() => {
    setUser(getMockSession());

    // Restore last known valid GPS coordinates & identified address without overwriting
    const persistedLoc = loadPersistedLocation();
    if (persistedLoc) {
      locationSnapshotRef.current = {
        location: persistedLoc.location,
        trail: persistedLoc.trail,
        identifiedAddress: persistedLoc.identifiedAddress,
        addressUpdatedAt: persistedLoc.addressUpdatedAt,
      };
      if (persistedLoc.geocodedCoords) {
        lastGeocodedRef.current = {
          latitude: persistedLoc.geocodedCoords.latitude,
          longitude: persistedLoc.geocodedCoords.longitude,
          timestampMs: persistedLoc.addressUpdatedAt
            ? Date.parse(persistedLoc.addressUpdatedAt) || Date.now()
            : Date.now(),
        };
      }
      setLocation(persistedLoc.location);
      setTrail(persistedLoc.trail);
      setIdentifiedAddress(persistedLoc.identifiedAddress);
      setAddressUpdatedAt(persistedLoc.addressUpdatedAt);
    }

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
        const [me, apiContacts, apiSessions, myAlertsRes, incomingRes] = await Promise.all([
          apiClient.getMe(),
          apiClient.listContacts(),
          apiClient.listSessions(),
          apiClient.listMyAlerts(5).catch(() => ({ total: 0, alerts: [] })),
          apiClient.listIncomingAlerts(20).catch(() => ({ total: 0, alerts: [] })),
        ]);

        setIncomingAlerts(incomingRes.alerts || []);

        // Automatic device registration on login / launch for authenticated users
        void pushNotificationService.autoRegisterOnLogin(me.id).then((subRes) => {
          if (subRes && subRes.success) {
            setNotificationPermission('granted');
          } else {
            void pushNotificationService.getPermissionState().then((perm) => {
              if (perm === 'granted') setNotificationPermission('granted');
              else if (perm === 'denied') setNotificationPermission('denied');
              else setNotificationPermission('default');
            });
          }
        });

        // Restore unresolved alert card only if its 2-minute visibility window is still active
        const latestAlert = (myAlertsRes.alerts || []).find((a) => a.status !== 'RESOLVED');
        if (latestAlert) {
          let expiresAt: number | null = null;
          try {
            const raw = localStorage.getItem(ALERT_BANNER_STORAGE_KEY);
            if (raw) {
              const parsed = JSON.parse(raw) as { alertId?: string; expiresAt?: number };
              if (parsed.alertId === latestAlert.alert_id && typeof parsed.expiresAt === 'number') {
                expiresAt = parsed.expiresAt;
              }
            }
          } catch {
            // Ignore malformed storage
          }

          if (expiresAt === null && latestAlert.created_at) {
            const createdMs = Date.parse(latestAlert.created_at);
            if (!Number.isNaN(createdMs)) {
              expiresAt = createdMs + ALERT_CARD_TTL_MS;
              try {
                localStorage.setItem(
                  ALERT_BANNER_STORAGE_KEY,
                  JSON.stringify({ alertId: latestAlert.alert_id, expiresAt })
                );
              } catch {
                // Ignore storage quota errors
              }
            }
          }

          if (expiresAt && expiresAt > Date.now()) {
            setActiveAlert(latestAlert);
            setAlertExpiresAt(expiresAt);
          }
        }

        const syncedUser = createUserFromAuth(me.email, me.full_name, me.id);
        setUser(syncedUser);
        saveMockSession(syncedUser);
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

  const performReverseGeocode = useCallback(
    async (latitude: number, longitude: number, force = false) => {
      if (!isValidCoordinates(latitude, longitude)) return;
      if (isGeocodingRef.current) return;

      const last = lastGeocodedRef.current;
      const hasAddress = Boolean(locationSnapshotRef.current.identifiedAddress);
      if (!force && hasAddress && last) {
        const movedMeters = haversineDistanceMeters(
          last.latitude,
          last.longitude,
          latitude,
          longitude
        );
        const elapsedMs = Date.now() - last.timestampMs;
        if (movedMeters < 35 && elapsedMs < 45_000) {
          return;
        }
      }

      isGeocodingRef.current = true;
      setIsGeocoding(true);
      setGeocodingError(null);

      try {
        const res = await reverseGeocodeDetailed(latitude, longitude);
        if (res.ok && res.address) {
          const nowIso = new Date().toISOString();
          setIdentifiedAddress(res.address);
          setAddressUpdatedAt(nowIso);
          setGeocodingError(null);
          lastGeocodedRef.current = {
            latitude,
            longitude,
            timestampMs: Date.now(),
          };
          locationSnapshotRef.current.identifiedAddress = res.address;
          locationSnapshotRef.current.addressUpdatedAt = nowIso;

          if (locationSnapshotRef.current.location) {
            savePersistedLocation({
              location: locationSnapshotRef.current.location,
              trail: locationSnapshotRef.current.trail,
              identifiedAddress: res.address,
              addressUpdatedAt: nowIso,
              geocodedCoords: { latitude, longitude },
            });
          }
        } else {
          setGeocodingError(res.error || 'Unable to identify street address');
        }
      } finally {
        isGeocodingRef.current = false;
        setIsGeocoding(false);
      }
    },
    []
  );

  // Stop location tracking
  const stopLocationWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof window !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsLiveTracking(false);
    setGpsStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, []);

  // Request browser location permission and start live GPS tracking
  const startLocationWatch = useCallback(
    (currentSessionId?: string) => {
      if (typeof window === 'undefined' || !navigator.geolocation) {
        setLocationPermission('unsupported');
        setIsLiveTracking(false);
        setGpsStatus('error');
        setGpsError('Geolocation is not supported by this browser.');
        return;
      }

      const sessId = currentSessionId || activeSessionId || 'session_hershield_demo';
      setGpsStatus('acquiring');
      setGpsError(null);

      const handleValidPosition = (pos: GeolocationPosition) => {
        const { latitude, longitude, accuracy, altitude, speed, heading } = pos.coords;
        if (!isValidCoordinates(latitude, longitude)) {
          return;
        }

        setLocationPermission('granted');
        setIsLiveTracking(true);
        setGpsStatus('active');
        setGpsError(null);

        const telemetry: LocationTelemetry = {
          latitude,
          longitude,
          accuracy,
          altitude,
          speed,
          heading,
          timestamp: new Date().toISOString(),
        };

        const nextTrail = [...locationSnapshotRef.current.trail.slice(-39), telemetry];
        locationSnapshotRef.current.location = telemetry;
        locationSnapshotRef.current.trail = nextTrail;

        setLocation(telemetry);
        setTrail(nextTrail);

        savePersistedLocation({
          location: telemetry,
          trail: nextTrail,
          identifiedAddress: locationSnapshotRef.current.identifiedAddress,
          addressUpdatedAt: locationSnapshotRef.current.addressUpdatedAt,
          geocodedCoords: lastGeocodedRef.current
            ? {
                latitude: lastGeocodedRef.current.latitude,
                longitude: lastGeocodedRef.current.longitude,
              }
            : null,
        });

        performReverseGeocode(latitude, longitude, false);

        apiClient.updateLocation({
          session_id: sessId,
          latitude: telemetry.latitude,
          longitude: telemetry.longitude,
          accuracy: telemetry.accuracy,
          altitude: telemetry.altitude,
          speed: telemetry.speed,
          heading: telemetry.heading,
        });
      };

      const handlePositionError = (err: GeolocationPositionError) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermission('denied');
          setIsLiveTracking(false);
          setGpsStatus('error');
          setGpsError('Location permission denied.');
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsStatus('error');
          setGpsError('GPS signal is currently unavailable.');
        } else if (err.code === err.TIMEOUT) {
          setGpsStatus('error');
          setGpsError('Location request timed out.');
        }
      };

      navigator.geolocation.getCurrentPosition(handleValidPosition, handlePositionError, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000,
      });

      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        handleValidPosition,
        handlePositionError,
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    },
    [activeSessionId, performReverseGeocode]
  );

  // Auto-start live GPS tracking if permission is already granted; clean up watch on unmount
  useEffect(() => {
    if (locationPermission === 'granted' && watchIdRef.current === null) {
      startLocationWatch();
    } else if (locationPermission === 'denied') {
      stopLocationWatch();
    }
  }, [locationPermission, startLocationWatch, stopLocationWatch]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof window !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const hasValidLocation =
    location !== null && isValidCoordinates(location.latitude, location.longitude);
  const canActivateSafetyMode =
    locationPermission === 'granted' && hasValidLocation && isLiveTracking;

  const activationRequirementMessage = canActivateSafetyMode
    ? null
    : locationPermission === 'denied'
    ? 'Location permission denied. Allow location in browser settings to activate Safety Mode.'
    : locationPermission === 'unsupported'
    ? 'Geolocation is unsupported in this browser. Safety Mode requires live GPS.'
    : locationPermission !== 'granted'
    ? 'Location permission is required to activate Safety Mode.'
    : !isLiveTracking
    ? 'Start live GPS tracking to activate Safety Mode.'
    : 'Waiting for valid GPS coordinates...';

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

  const refreshDashboardStats = useCallback(async () => {
    try {
      const [me, apiSessions] = await Promise.all([
        apiClient.getMe(),
        apiClient.listSessions(),
      ]);
      const latestSession = apiSessions[0];
      const lastCheckTime = latestSession?.ended_at || latestSession?.started_at;
      const lastCheckLabel = lastCheckTime
        ? new Date(lastCheckTime).toLocaleString('en-IN', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : 'No checks yet';

      setStats([
        {
          id: 'sessions',
          label: 'Safety Sessions',
          value: `${me.total_sessions} total ${me.total_sessions === 1 ? 'session' : 'sessions'}`,
          icon: 'shield',
          tone: 'primary',
        },
        {
          id: 'contacts',
          label: 'Emergency Contacts',
          value: `${me.contacts_count} trusted ${me.contacts_count === 1 ? 'contact' : 'contacts'}`,
          icon: 'users',
          tone: 'secondary',
        },
        {
          id: 'last-check',
          label: 'Last Safety Check',
          value: lastCheckLabel,
          icon: 'check',
          tone: 'success',
        },
      ]);
    } catch {
      // Keep existing stats if backend is unreachable
    }
  }, []);

  // Toggle Safety Mode (optimistic UI + single-request activation for instant response)
  const handleToggleSafetyMode = async () => {
    if (safetyStatus === 'inactive') {
      if (!canActivateSafetyMode) {
        setComingSoonFeature(
          activationRequirementMessage ||
            'Enable location permission and live GPS tracking before activating Safety Mode.'
        );
        return;
      }

      const nowIso = new Date().toISOString();
      const tempSessionId = `session_${Date.now()}`;

      // Immediate optimistic UI transition
      setActiveSessionId(tempSessionId);
      setElapsedSeconds(0);
      setSafetyStatus('active');

      // Persist in background without blocking the UI
      void (async () => {
        let sessionId = tempSessionId;
        try {
          const activated = await apiClient.createSession(true);
          sessionId = activated.session_id;
          setActiveSessionId(sessionId);
          void refreshDashboardStats();
        } catch {
          // Keep local session ID when offline
        }

        await savePersistedSession({
          sessionId,
          status: 'active',
          startedAt: nowIso,
          endedAt: null,
          voiceMonitoringState: 'active',
          locationMonitoringState: 'active',
          updatedAt: nowIso,
        });
      })();
    } else {
      const stoppingSessionId = activeSessionId;

      // Immediate optimistic UI transition
      setActiveSessionId(null);
      setSafetyStatus('inactive');
      setElapsedSeconds(0);
      setRiskEvaluation(null);

      // Persist stop + refresh stats in background without blocking the UI
      void (async () => {
        if (stoppingSessionId && !stoppingSessionId.startsWith('session_')) {
          try {
            await apiClient.updateSession(stoppingSessionId, 'stopped');
            void refreshDashboardStats();
          } catch {
            // Proceed with local stop
          }
        }
        await clearPersistedSession();
      })();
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
          ASSERTIVE_BOUNDARY: 0.45,
          VERBAL_CONFLICT: 0.62,
          POSSIBLE_THREAT: 0.84,
          POSSIBLE_DISTRESS: 0.9,
          UNKNOWN: 0.08,
        };
        const baseRisk = categoryRiskBase[category] ?? 0.08;
        const textScore =
          res.text_analysis?.distress_score ??
          res.text_distress_score ??
          baseRisk * (0.75 + 0.25 * Math.min(1, Math.max(0, confidence)));

        const rms = res.acoustic_analysis?.features?.rms_energy ?? 0;
        const meanPitch = res.acoustic_analysis?.features?.mean_pitch ?? 0;
        const activityRatio = res.acoustic_analysis?.features?.speech_activity_ratio ?? 0;
        const pitchBoost = meanPitch > 220 && activityRatio > 0.2 ? 0.15 : 0;
        const acousticScore =
          res.acoustic_analysis?.distress_score ??
          res.acoustic_distress_score ??
          Math.min(1.0, Math.max(0.0, rms * 8.0 + pitchBoost));

        const hasTranscript = Boolean(res.transcript && res.transcript.trim());
        const d2Payload = {
          contract_version: '1.0',
          session_id: currSess,
          chunk_id: `chunk_${Date.now().toString(36)}`,
          timestamp: res.timestamp,
          audio_duration_seconds: res.acoustic_analysis?.features?.speech_duration ?? 3.5,
          processing_status: res.processing_status,
          transcription: {
            status: hasTranscript ? 'completed' : 'empty',
            transcript: res.transcript,
            detected_language: res.detected_language,
          },
          text_analysis:
            hasTranscript && category !== 'UNKNOWN'
              ? {
                  status: 'completed',
                  text_distress_score: Number(textScore.toFixed(2)),
                  context_category: category,
                  classification_label: category.toLowerCase(),
                  confidence,
                }
              : {
                  status: 'skipped',
                  text_distress_score: null,
                  context_category: 'insufficient_text',
                  classification_label: null,
                  confidence: null,
                },
          acoustic_analysis: {
            status: 'completed',
            acoustic_distress_score: Number(acousticScore.toFixed(2)),
            features: res.acoustic_analysis?.features ?? {},
          },
        };

        const result = await apiClient.evaluateRisk(d2Payload);
        setRiskEvaluation(result);

        if (
          result.recommended_action === 'SAFETY_CHECK' ||
          result.recommended_action === 'EMERGENCY_ALERT' ||
          result.risk_level === 'HIGH'
        ) {
          void handleTriggerEmergency(
            'AUTOMATIC_VOICE_RISK',
            `Automatic distress detected (${result.risk_level} risk)`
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

      // Automatic distress detection: immediately trigger SOS alert without confirmation modal
      if (
        result.recommended_action === 'SAFETY_CHECK' ||
        result.recommended_action === 'EMERGENCY_ALERT' ||
        result.risk_level === 'HIGH'
      ) {
        void handleTriggerEmergency(
          'AUTOMATIC_VOICE_RISK',
          `Automatic distress detected (${result.risk_level} risk)`
        );
      }
    } catch (err) {
      console.error('Failed to evaluate D2 evidence:', err);
    } finally {
      setIsEvaluating(false);
    }
  };

  // Emergency Alert Triggers (Fetches fresh GPS if needed, dispatches notifications & shows top notification)
  const handleTriggerEmergency = async (
    triggerSource: string = 'MANUAL_SOS',
    notes: string = 'Immediate SOS Trigger clicked'
  ) => {
    // Immediate SOS trigger requires valid location, matching Start Safety Mode
    if (triggerSource === 'MANUAL_SOS' && !canActivateSafetyMode) {
      console.warn('Immediate SOS Trigger blocked: Location permission and active GPS tracking are required.');
      return;
    }

    const currSess = activeSessionId || 'session_hershield_demo';
    let targetLat: number | null = hasValidLocation && location ? location.latitude : null;
    let targetLng: number | null = hasValidLocation && location ? location.longitude : null;
    let targetAddress: string | null = identifiedAddress || null;
    let locationErrorReason: string | null = null;

    // Immediately attempt fresh GPS fix if coordinates are not currently held or live tracking is inactive
    if (
      (targetLat === null || targetLng === null || !isLiveTracking) &&
      typeof navigator !== 'undefined' &&
      'geolocation' in navigator
    ) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 3500,
            maximumAge: 10000,
          });
        });
        if (isValidCoordinates(pos.coords.latitude, pos.coords.longitude)) {
          targetLat = pos.coords.latitude;
          targetLng = pos.coords.longitude;
          if (!targetAddress) {
            try {
              const geo = await reverseGeocodeDetailed(targetLat, targetLng);
              if (geo.address) targetAddress = geo.address;
            } catch {
              // Address optional; coordinates still available
            }
          }
        }
      } catch (geoErr: any) {
        locationErrorReason =
          geoErr?.code === 1
            ? 'Location permission denied'
            : geoErr?.code === 3
            ? 'GPS request timed out'
            : 'GPS coordinates unavailable';
      }
    } else if (targetLat === null || targetLng === null) {
      locationErrorReason = 'Geolocation not supported or unavailable';
    }

    const locationAvailable = targetLat !== null && targetLng !== null;
    const mapsLink = locationAvailable
      ? `https://maps.google.com/?q=${targetLat},${targetLng}`
      : null;

    const finalNotes = locationAvailable
      ? targetAddress
        ? `${notes} (Location: ${targetAddress})`
        : notes
      : `${notes} — Location unavailable; SOS dispatched without GPS coordinates`;

    try {
      const [alert, latestContacts] = await Promise.all([
        apiClient.triggerAlert({
          session_id: currSess,
          severity: 'HIGH',
          trigger_source: triggerSource,
          user_id: user?.id,
          user_name: user?.name,
          latitude: targetLat,
          longitude: targetLng,
          address: targetAddress,
          maps_link: mapsLink,
          notes: finalNotes,
          idempotency_key: `sos_${currSess}_${Date.now()}`,
        }),
        apiClient.listContacts().catch(() => null),
      ]);

      if (latestContacts) {
        setContacts(latestContacts.map(mapApiContact));
      }

      const notifications = alert.notifications || [];
      const totalContacts = notifications.length;

      // 1. Zero trusted contacts -> redirect to add contacts
      if (totalContacts === 0 || alert.status === 'NO_CONTACTS') {
        const guidanceMsg =
          "You haven't added any trusted contacts yet. Add someone you trust so Himmat can notify them during an emergency.";
        try {
          sessionStorage.setItem('himmat_contacts_banner', guidanceMsg);
          localStorage.removeItem(ALERT_BANNER_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        setActiveAlert(null);
        setAlertExpiresAt(null);
        setTopNotification({
          tone: 'warning',
          message: guidanceMsg,
        });
        router.push('/contacts?reason=no_contacts&add=true');
        return;
      }

      const resolvedAlert: EmergencyAlertItem = {
        ...alert,
        address: alert.address ?? targetAddress,
      };
      const expiresAt = Date.now() + ALERT_CARD_TTL_MS;
      try {
        localStorage.setItem(
          ALERT_BANNER_STORAGE_KEY,
          JSON.stringify({ alertId: resolvedAlert.alert_id, expiresAt })
        );
      } catch {
        // Ignore storage errors
      }
      setActiveAlert(resolvedAlert);
      setAlertExpiresAt(expiresAt);

      const successfulNotifs = notifications.filter(
        (n) => n.status !== 'FAILED' && n.status !== 'PUSH_FAILED'
      );
      const failedNotifs = notifications.filter(
        (n) => n.status === 'FAILED' || n.status === 'PUSH_FAILED'
      );
      const successfulCount = successfulNotifs.length;
      const failedCount = failedNotifs.length;

      // 2. Complete notification delivery failure
      if (successfulCount === 0 && (failedCount > 0 || alert.status === 'FAILED')) {
        setTopNotification({
          tone: 'error',
          message:
            'SOS alert created, but notification delivery failed. Please check your trusted contacts.',
        });
      }
      // 3. Partial notification delivery
      else if (successfulCount > 0 && failedCount > 0) {
        const notifWord = successfulCount === 1 ? 'notification' : 'notifications';
        const msg = locationAvailable
          ? `Location fetched successfully. SOS alert ${notifWord} sent to ${successfulCount} of ${totalContacts} trusted contacts.`
          : `Location could not be fetched. SOS alert ${notifWord} sent to ${successfulCount} of ${totalContacts} trusted contacts.`;
        setTopNotification({
          tone: 'warning',
          message: msg,
        });
      }
      // 4. Complete successful delivery
      else if (locationAvailable) {
        const message =
          successfulCount === 1
            ? 'Location fetched successfully. SOS alert notification sent to 1 trusted contact.'
            : `Location fetched successfully. SOS alert notifications sent to ${successfulCount} trusted contacts.`;
        setTopNotification({
          tone: 'success',
          message,
        });
      } else {
        const message =
          successfulCount === 1
            ? 'Location could not be fetched, but SOS alert notification sent to 1 trusted contact.'
            : `Location could not be fetched, but SOS alert notifications sent to ${successfulCount} trusted contacts.`;
        setTopNotification({
          tone: 'warning',
          message,
        });
      }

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
      const errMsg =
        err instanceof Error ? err.message : 'Unable to reach emergency alert service';
      setTopNotification({
        tone: 'error',
        message: `Failed to send SOS alert: ${errMsg}`,
      });
    }
  };

  const handleResolveAlert = async (alertId: string, notes?: string) => {
    await apiClient.resolveAlert(alertId, notes || 'User confirmed safe');
    try {
      localStorage.removeItem(ALERT_BANNER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveAlert(null);
    setAlertExpiresAt(null);
    setAlertRemainingSeconds(null);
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
          ? { ...c, notificationStatus: 'SENT', lastPingAt: new Date().toISOString() }
          : c
      )
    );
  };

  const handleLogout = async () => {
    await logoutUser();
    await clearPersistedSession();
    router.push('/auth');
  };

  const isSafetyActive = safetyStatus === 'active';

  const dockHandlersRef = useRef({
    toggleSafety: () => {},
    triggerSOS: () => {},
  });
  dockHandlersRef.current = {
    toggleSafety: () => {
      void handleToggleSafetyMode();
    },
    triggerSOS: () => {
      void handleTriggerEmergency('MANUAL_SOS', 'Floating urgent SOS button clicked');
    },
  };

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(HIMMAT_SAFETY_STATE_EVENT, { detail: { active: isSafetyActive } })
    );
  }, [isSafetyActive]);

  useEffect(() => {
    const onToggle = () => dockHandlersRef.current.toggleSafety();
    const onSOS = () => dockHandlersRef.current.triggerSOS();
    window.addEventListener(HIMMAT_SAFETY_TOGGLE_EVENT, onToggle);
    window.addEventListener(HIMMAT_SOS_TRIGGER_EVENT, onSOS);
    return () => {
      window.removeEventListener(HIMMAT_SAFETY_TOGGLE_EVENT, onToggle);
      window.removeEventListener(HIMMAT_SOS_TRIGGER_EVENT, onSOS);
    };
  }, []);

  const unacknowledgedIncomingCount = incomingAlerts.filter(
    (a) => a.alert_status !== 'RESOLVED' && a.notification_status !== 'ACKNOWLEDGED'
  ).length;

  const activeUnacknowledgedIncoming = incomingAlerts.filter(
    (a) =>
      a.alert_status !== 'RESOLVED' &&
      a.notification_status !== 'ACKNOWLEDGED' &&
      !dismissedBannerAlertIds.includes(a.alert_id)
  );

  return (
    <div className="min-h-screen flex flex-col bg-paper-grid">
      <Header
        user={user}
        onLogout={handleLogout}
        unacknowledgedAlertsCount={unacknowledgedIncomingCount}
      />

      {/* Non-blocking Top-Level SOS / Distress Notification Banner */}
      {topNotification && (
        <div
          role="alert"
          aria-live="assertive"
          className="max-w-6xl w-full mx-auto px-gutter-md sm:px-gutter-lg pt-gutter-md"
        >
          <div
            className={`rounded-xl border-2 border-[#1E1E1E] shadow-editorial-sm px-gutter-md py-3 flex items-center justify-between gap-gutter-sm ${
              topNotification.tone === 'success'
                ? 'bg-emerald-50 text-emerald-950'
                : topNotification.tone === 'warning'
                ? 'bg-amber-50 text-amber-950'
                : 'bg-red-50 text-red-950'
            }`}
          >
            <div className="flex items-center gap-gutter-sm">
              {topNotification.tone === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle
                  className={`w-5 h-5 shrink-0 ${
                    topNotification.tone === 'warning' ? 'text-amber-700' : 'text-red-700'
                  }`}
                  aria-hidden="true"
                />
              )}
              <p className="font-body text-sm sm:text-base font-bold">
                {topNotification.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTopNotification(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md hover:bg-black/5 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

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
      <main className="flex-1 w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex flex-col gap-gutter-lg pb-24">
        {/* Compact, Prominent Incoming SOS Alert Banner (Dismissible, doesn't cancel alert) */}
        {activeUnacknowledgedIncoming.length > 0 && (
          <section
            role="alert"
            aria-label="Active emergency notification"
            className="rounded-xl border-2 border-[#1E1E1E] bg-danger-tint shadow-editorial px-4 py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in"
          >
            <div className="flex items-start sm:items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-sos-coral border-2 border-[#1E1E1E] text-white flex items-center justify-center shrink-0 animate-pulse">
                <BellRing className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-serif font-bold text-base sm:text-lg text-on-danger">
                    Emergency SOS from {activeUnacknowledgedIncoming[0].sender_name}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sos-coral text-white font-mono text-[11px] font-bold border border-[#1E1E1E]">
                    {activeUnacknowledgedIncoming[0].severity}
                  </span>
                  {activeUnacknowledgedIncoming.length > 1 && (
                    <span className="px-2 py-0.5 rounded bg-pastel-butter text-[#1E1E1E] font-mono text-[11px] font-bold border border-[#1E1E1E]">
                      +{activeUnacknowledgedIncoming.length - 1} more
                    </span>
                  )}
                </div>
                <p className="font-body text-xs text-light-on-surface-variant flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span>
                    Immediate assistance requested ·{' '}
                    {activeUnacknowledgedIncoming[0].created_at
                      ? formatLocalTime(activeUnacknowledgedIncoming[0].created_at)
                      : 'Just now'}
                  </span>
                  {activeUnacknowledgedIncoming[0].address &&
                    activeUnacknowledgedIncoming[0].address !== 'Location unavailable' && (
                      <span className="font-medium text-[#1E1E1E]">
                        · {activeUnacknowledgedIncoming[0].address}
                      </span>
                    )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <Link
                href={`/alerts?id=${encodeURIComponent(activeUnacknowledgedIncoming[0].alert_id)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border-2 border-[#1E1E1E] shadow-editorial-sm font-body text-xs font-bold text-[#1E1E1E] hover:bg-pastel-butter transition-colors"
              >
                <span>View SOS</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDismissedBannerAlertIds((prev) => [
                    ...prev,
                    activeUnacknowledgedIncoming[0].alert_id,
                  ]);
                }}
                aria-label="Dismiss banner"
                title="Dismiss banner"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/80 border-2 border-[#1E1E1E] text-[#1E1E1E] hover:bg-light-surface-container transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {/* 1. Header & Welcome section */}
        <WelcomeSection />

        {/* 2. Compact Tap-to-Expand Location Map */}
        <LocationMapCard
          location={location}
          trail={trail}
          permissionState={locationPermission}
          isTracking={isLiveTracking}
          gpsStatus={gpsStatus}
          gpsError={gpsError}
          identifiedAddress={identifiedAddress}
          addressUpdatedAt={addressUpdatedAt}
          isGeocoding={isGeocoding}
          geocodingError={geocodingError}
          onRefreshLocation={() => startLocationWatch()}
          onRequestPermission={() => startLocationWatch()}
          onRetryGeocoding={() => {
            if (location && isValidCoordinates(location.latitude, location.longitude)) {
              performReverseGeocode(location.latitude, location.longitude, true);
            }
          }}
        />

        {/* 3. Safety Mode & Urgent SOS activation card + Connected Emergency Alert Active card */}
        <div className="flex flex-col gap-3">
          <SafetyModeCard
            status={safetyStatus}
            elapsedSeconds={elapsedSeconds}
            canActivate={canActivateSafetyMode}
            activationRequirementMessage={activationRequirementMessage}
            onEnableLocation={
              locationPermission !== 'denied' && locationPermission !== 'unsupported'
                ? () => startLocationWatch()
                : undefined
            }
            voiceMonitoring={{
              label: 'Voice',
              detail: isSafetyActive ? 'Listening' : 'Standby',
              isMock: false,
              active: isSafetyActive,
            }}
            locationMonitoring={{
              label: 'Location',
              detail: isLiveTracking && hasValidLocation
                ? 'Live GPS'
                : hasValidLocation
                ? 'Saved'
                : 'Waiting',
              isMock: false,
              active: isLiveTracking && hasValidLocation,
            }}
            onToggle={handleToggleSafetyMode}
            onTriggerSOS={() => handleTriggerEmergency('MANUAL_SOS', 'Hero urgent SOS button clicked')}
          />

          {activeAlert && activeAlert.status !== 'RESOLVED' && (
            <EmergencyAlertStatusCard
              activeAlert={activeAlert}
              remainingSeconds={alertRemainingSeconds}
              onResolveAlert={handleResolveAlert}
            />
          )}
        </div>

        {/* 4. Live Safety Status */}
        <RiskMonitoringCard
          evaluation={riskEvaluation}
          isEvaluating={isEvaluating}
          isMonitoring={isSafetyActive}
          onSimulateD2Chunk={handleSimulateD2Chunk}
        />

        {/* 5. Voice Protection */}
        <VoiceModuleContainer
          isSafetyActive={isSafetyActive}
          sessionId={activeSessionId || 'session_hershield_demo'}
          onAnalysisComplete={handleVoiceAnalysisComplete}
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
    </div>
  );
}
