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
    value: '12 total sessions',
    icon: 'shield',
    tone: 'primary',
  },
  {
    id: 'contacts',
    label: 'Emergency Contacts',
    value: '3 trusted contacts',
    icon: 'users',
    tone: 'secondary',
  },
  {
    id: 'last-check',
    label: 'Last Safety Check',
    value: 'Yesterday, 8:30 PM',
    icon: 'check',
    tone: 'success',
  },
];

export const MOCK_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'contact-mom',
    name: 'Mom',
    relationship: 'Mother',
    phone: '+1 (555) 234-8910',
    initials: 'M',
    avatarTone: 'primary',
  },
  {
    id: 'contact-friend',
    name: 'Chloe Vance',
    relationship: 'Best Friend',
    phone: '+1 (555) 391-4428',
    initials: 'CV',
    avatarTone: 'secondary',
  },
  {
    id: 'contact-emergency',
    name: 'Campus Security',
    relationship: 'Emergency Contact',
    phone: '+1 (555) 900-2411',
    initials: 'CS',
    avatarTone: 'neutral',
  },
];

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
