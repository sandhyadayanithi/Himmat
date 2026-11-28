import React from 'react';
import { BatteryCharging, Info, Share2, ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import type { SafetyTip } from '@/types/hershield';

interface SafetyTipsProps {
  tips: SafetyTip[];
}

function TipIcon({ icon }: { icon: SafetyTip['icon'] }) {
  switch (icon) {
    case 'battery':
      return (
        <BatteryCharging
          className="w-4 h-4 text-light-on-primary-container shrink-0 mt-1"
          aria-hidden="true"
        />
      );
    case 'share':
      return (
        <Share2
          className="w-4 h-4 text-light-on-primary-container shrink-0 mt-1"
          aria-hidden="true"
        />
      );
    case 'shield':
      return (
        <ShieldAlert
          className="w-4 h-4 text-light-on-primary-container shrink-0 mt-1"
          aria-hidden="true"
        />
      );
  }
}

export function SafetyTips({ tips }: SafetyTipsProps) {
  return (
    <section className="lg:col-span-1" aria-labelledby="tips-heading">
      <Card variant="filled" className="p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center gap-gutter-sm">
          <span className="w-8 h-8 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
            <Info className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2
            id="tips-heading"
            className="font-body text-title-lg text-light-on-primary-container"
          >
            Stay prepared
          </h2>
        </header>

        <ul className="flex flex-col gap-gutter-sm">
          {tips.map((tip) => (
            <li key={tip.id} className="flex items-start gap-gutter-sm">
              <TipIcon icon={tip.icon} />
              <span className="font-body text-body-md text-light-on-surface text-pretty">
                {tip.text}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
