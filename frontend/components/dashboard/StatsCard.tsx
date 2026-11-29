import React from 'react';
import { CheckCircle2, Shield, Users } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { DashboardStat } from '@/types/hershield';

interface StatsCardProps {
  stat: DashboardStat;
}

const TONE_CLASSES: Record<DashboardStat['tone'], string> = {
  primary: 'bg-pastel-butter text-[#1E1E1E]',
  secondary: 'bg-pastel-lavender text-[#1E1E1E]',
  success: 'bg-pastel-mint text-[#1E1E1E]',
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
      variant="outlined"
      className="h-full p-gutter-lg flex flex-col justify-between gap-gutter-sm"
    >
      <header className="flex items-center justify-between gap-gutter-sm">
        <h3 className="font-body text-label-md font-medium text-light-on-surface-variant">
          {stat.label}
        </h3>
        <span
          className={`w-9 h-9 rounded-lg border-2 border-[#1E1E1E] flex items-center justify-center ${TONE_CLASSES[stat.tone]}`}
        >
          <StatIcon icon={stat.icon} />
        </span>
      </header>
      <p className="font-serif font-bold text-headline-md text-[#1E1E1E] tabular-nums">
        {stat.value}
      </p>
    </Card>
  );
}
