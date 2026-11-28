'use client';

import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  Clock,
  Phone,
  Send,
  Shield,
  Smartphone,
  UserCheck,
  Users,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { EmergencyContact } from '@/types/hershield';

interface TrustedContactsDashboardProps {
  contacts: EmergencyContact[];
  onSendTestPing?: (contactId: string) => void;
}

export function TrustedContactsDashboard({
  contacts,
  onSendTestPing,
}: TrustedContactsDashboardProps) {
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [pingSuccess, setPingSuccess] = useState<string | null>(null);

  const handlePing = (contactId: string) => {
    setPingingId(contactId);
    onSendTestPing?.(contactId);
    setTimeout(() => {
      setPingingId(null);
      setPingSuccess(contactId);
      setTimeout(() => setPingSuccess(null), 3000);
    }, 800);
  };

  return (
    <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <div>
            <h3 className="font-title text-title-md text-light-on-surface">
              Trusted Contacts & Appwrite Push / Bird SMS
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Multi-channel emergency alerts via Appwrite Push & Bird SMS
            </p>
          </div>
        </div>

        <span className="font-mono text-label-sm text-light-on-surface-variant">
          {contacts.length} Contacts Synced
        </span>
      </div>

      {/* Contacts List with live dispatch status */}
      <div className="flex flex-col gap-gutter-sm">
        {contacts.map((contact) => {
          const isPinging = pingingId === contact.id;
          const isSuccess = pingSuccess === contact.id;

          return (
            <div
              key={contact.id}
              className="p-3 rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-pineapple-yellow/30 text-light-on-primary-container font-headline text-label-lg font-bold flex items-center justify-center shrink-0">
                  {contact.initials}
                </span>

                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-title text-label-lg font-semibold text-light-on-surface">
                      {contact.name}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-light-surface-container text-light-on-surface-variant text-[11px] font-mono">
                      {contact.relationship}
                    </span>
                  </div>

                  <span className="font-mono text-label-sm text-light-on-surface-variant flex items-center gap-1.5 mt-0.5">
                    <Phone className="w-3 h-3" />
                    {contact.phone}
                  </span>
                </div>
              </div>

              {/* Status and Action */}
              <div className="flex items-center gap-3 self-end sm:self-auto">
                {/* Delivery Status Badge */}
                <div className="flex items-center gap-1.5 font-mono text-[12px] px-2 py-1 rounded bg-light-surface border border-light-outline-variant text-on-success-tint">
                  <Smartphone className="w-3.5 h-3.5 text-natural-green" />
                  <span>SMS/PUSH {contact.notificationStatus || 'READY'}</span>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isPinging}
                  onClick={() => handlePing(contact.id)}
                  title="Test Appwrite Push & Bird SMS delivery"
                >
                  <Send className={`w-3.5 h-3.5 mr-1 ${isPinging ? 'animate-spin' : ''}`} />
                  <span className="text-label-sm">
                    {isSuccess ? 'Ping Sent!' : isPinging ? 'Sending...' : 'Test Ping'}
                  </span>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
