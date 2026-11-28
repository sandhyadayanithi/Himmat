import React from 'react';
import { CheckCircle2, Shield, Users } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { DashboardStat } from '@/types/hershield';

interface StatsCardProps {
  stat: DashboardStat;
}

const TONE_CLASSES: Record<DashboardStat['tone'], string> = {
  primary: 'bg-light-primary-container text-light-on-primary-container',
  secondary: 'bg-light-secondary-container text-light-on-secondary-container',
  success: 'bg-success-tint text-on-success-tint',
};

function StatIcon({ icon }: { icon: DashboardStat['icon'] }) {
  switch (icon) {
    case 'shield':
      return <Shield className="w-4 h-4" aria-hidden="true" />;
    case 'users':
      return <Users className="w-4 h-4" aria-hidden="true" />;
    case 'check':
      return <CheckCircle2 className="w-4 h-4" aria-hidden="true" />;
  }
}

export function StatsCard({ stat }: StatsCardProps) {
  return (
    <Card
      variant="elevated"
      className="h-full p-gutter-lg flex flex-col justify-between gap-gutter-sm"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <h3 className="font-body text-label-md text-light-on-surface-variant">
          {stat.label}
        </h3>
        <span
          className={`w-9 h-9 rounded-md flex items-center justify-center ${TONE_CLASSES[stat.tone]}`}
        >
          <StatIcon icon={stat.icon} />
        </span>
      </header>
      <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
        {stat.value}
      </p>
    </Card>
  );
}
