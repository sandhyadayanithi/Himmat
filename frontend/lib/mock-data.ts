import type {
  DashboardStat,
  EmergencyContact,
  SafetyTip,
  UserProfile,
} from '@/types/hershield';

export const MOCK_USER: UserProfile = {
  id: 'usr_maya_01',
  name: 'Maya Lin',
  email: 'maya@hershield.app',
  initials: 'ML',
};

export const MOCK_CREDENTIALS = {
  email: 'maya@hershield.app',
  password: 'SafetyFirst2026',
};

export const MOCK_STATS: DashboardStat[] = [
  {
    id: 'sessions',
    label: 'Safety Sessions',
    value: '0 total sessions',
    icon: 'shield',
    tone: 'primary',
  },
  {
    id: 'contacts',
    label: 'Emergency Contacts',
    value: '0 trusted contacts',
    icon: 'users',
    tone: 'secondary',
  },
  {
    id: 'last-check',
    label: 'Last Safety Check',
    value: 'No checks yet',
    icon: 'check',
    tone: 'success',
  },
];

export const MOCK_EMERGENCY_CONTACTS: EmergencyContact[] = [];

export const MOCK_SAFETY_TIPS: SafetyTip[] = [
  {
    id: 'tip-charge',
    text: 'Keep your phone charged.',
    icon: 'battery',
  },
  {
    id: 'tip-share',
    text: 'Share your journey with someone you trust.',
    icon: 'share',
  },
  {
    id: 'tip-activate',
    text: 'Activate Safety Mode before travelling alone.',
    icon: 'shield',
  },
];

export function formatSessionDuration(totalSeconds: number): string {
  const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}
