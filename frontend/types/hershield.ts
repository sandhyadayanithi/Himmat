export type AuthMode = 'login' | 'signup';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  initials: string;
}

export interface AuthCredentials {
  name?: string;
  email: string;
  password: string;
}

export type SafetyModeStatus = 'inactive' | 'active';

/**
 * Shared monitoring indicator state designed so D2 (voice intelligence)
 * and D3 (location & risk assessment) can plug into SafetyModeCard.
 */
export interface MonitoringStatus {
  label: string;
  detail: string;
  isMock: boolean;
  active: boolean;
}

export interface SafetySessionState {
  status: SafetyModeStatus;
  startedAt: string | null;
  elapsedSeconds: number;
  voiceMonitoring: MonitoringStatus;
  locationMonitoring: MonitoringStatus;
}

export interface DashboardStat {
  id: string;
  label: string;
  value: string;
  icon: 'shield' | 'users' | 'check';
  tone: 'primary' | 'secondary' | 'success';
}

export interface EmergencyContact {
  id: string;
  contact_user_id?: string | null;
  name: string;
  relationship: string;
  phone?: string | null;
  email?: string | null;
  initials: string;
  avatarTone: 'primary' | 'secondary' | 'neutral';
  push_target_id?: string;
  fcmToken?: string;
  notificationStatus?: 'CREATED' | 'QUEUED' | 'SENT' | 'FAILED' | 'OPENED' | 'ACKNOWLEDGED';
  lastPingAt?: string;
}

export interface SafetyTip {
  id: string;
  text: string;
  icon: 'battery' | 'share' | 'shield';
}

// -------------------------------------------------------------
// D3: Risk, Location, and Emergency Alert Types
// -------------------------------------------------------------

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type RecommendedAction = 'MONITOR' | 'SAFETY_CHECK' | 'EMERGENCY_ALERT';

export interface RiskBreakdown {
  acoustic_component?: number | null;
  text_component?: number | null;
  temporal_history_component?: number | null;
  temporal_confirmation_met: boolean;
  consecutive_high_chunks: number;
  signals_detected: string[];
}

export interface RiskEvaluationResult {
  session_id: string;
  risk_level: RiskLevel;
  risk_score: number;
  recommended_action: RecommendedAction;
  reason_codes?: string[];
  evidence_quality?: string;
  decision_timestamp?: string;
  breakdown?: RiskBreakdown;
  escalation_state?: string;
  evaluated_at?: string;
}

export interface LocationTelemetry {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  speed?: number | null;
  heading?: number | null;
  battery_level?: number | null;
  timestamp: string;
  address?: string;
}

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AlertStatus =
  | 'UNACKNOWLEDGED'
  | 'ACKNOWLEDGED'
  | 'RESOLVED'
  | 'NO_CONTACTS'
  | 'CREATED'
  | 'QUEUED'
  | 'SENT'
  | 'PARTIAL'
  | 'FAILED'
  | 'OPENED'
  | string;
export type TriggerSource = 'AUTOMATIC_VOICE_RISK' | 'MANUAL_SOS' | 'SAFETY_CHECK_TIMEOUT' | 'DURESS_TRIGGER';

export interface AlertNotificationItem {
  id: string;
  recipient_user_id?: string | null;
  device_id?: string | null;
  contact_id: string;
  contact_name: string;
  contact_target: string;
  channel: 'APPWRITE_PUSH' | 'BIRD_EMAIL' | string;
  status: 'CREATED' | 'QUEUED' | 'SENT' | 'FAILED' | 'OPENED' | 'ACKNOWLEDGED' | string;
  provider_message_id?: string | null;
  fcm_message_id?: string | null;
  error_message?: string | null;
  sent_at?: string | null;
  opened_at?: string | null;
  acknowledged_at?: string | null;
}

export interface IncomingAlertItem {
  alert_id: string;
  notification_id: string;
  sender_user_id?: string | null;
  sender_name: string;
  severity: AlertSeverity;
  trigger_source: TriggerSource;
  alert_status: AlertStatus;
  notification_status: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  maps_link?: string | null;
  created_at?: string | null;
  opened_at?: string | null;
  acknowledged_at?: string | null;
}

export interface EmergencyAlertItem {
  alert_id: string;
  session_id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  trigger_source: TriggerSource;
  user_id?: string;
  user_name?: string | null;
  risk_score?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  maps_link?: string | null;
  notes?: string | null;
  created_at: string;
  resolved_at?: string | null;
  resolved_by_user_id?: string | null;
  notifications: AlertNotificationItem[];
  idempotent_replay?: boolean;
}

export type PermissionStatusState = 'prompt' | 'granted' | 'denied' | 'unsupported';
