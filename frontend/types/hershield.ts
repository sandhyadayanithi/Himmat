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
 * and D3 (location & risk assessment) can plug into SafetyModeCard later.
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
  name: string;
  relationship: string;
  phone: string;
  initials: string;
  avatarTone: 'primary' | 'secondary' | 'neutral';
}

export interface SafetyTip {
  id: string;
  text: string;
  icon: 'battery' | 'share' | 'shield';
}
