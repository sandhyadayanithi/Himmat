'use client';

import React, { useState } from 'react';
import {
  Phone,
  Send,
  Smartphone,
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-gutter-sm">
          <span className="w-9 h-9 rounded-lg bg-pastel-lavender border-2 border-[#1E1E1E] text-[#1E1E1E] flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <div>
            <h3 className="font-serif font-bold text-title-lg text-[#1E1E1E]">
              Trusted Contacts
            </h3>
            <p className="font-body text-label-sm text-light-on-surface-variant">
              Notified immediately via SMS &amp; push if you trigger SOS
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-light-surface-container border border-[#1E1E1E] font-mono text-label-sm font-medium text-[#1E1E1E] self-start sm:self-auto">
          {contacts.length} {contacts.length === 1 ? 'Contact' : 'Contacts'}
        </span>
      </div>

      {/* Contacts List */}
      <div className="flex flex-col gap-gutter-sm">
        {contacts.map((contact) => {
          const isPinging = pingingId === contact.id;
          const isSuccess = pingSuccess === contact.id;

          return (
            <div
              key={contact.id}
              className="p-3.5 rounded-xl bg-light-surface-container-low border-2 border-[#1E1E1E] flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-pastel-butter border-2 border-[#1E1E1E] text-[#1E1E1E] font-serif text-label-lg font-bold flex items-center justify-center shrink-0">
                  {contact.initials}
                </span>

                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-title text-label-lg font-bold text-[#1E1E1E]">
                      {contact.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#1E1E1E] text-[#1E1E1E] text-[11px] font-medium">
                      {contact.relationship}
                    </span>
                  </div>

                  <span className="font-mono text-label-sm text-light-on-surface-variant flex items-center gap-1.5 mt-0.5">
                    <Phone className="w-3 h-3" />
                    {contact.phone}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-end sm:self-auto">
                <div className="flex items-center gap-1.5 font-body text-label-sm font-semibold px-2.5 py-1 rounded-full bg-pastel-mint border border-[#1E1E1E] text-[#1E1E1E]">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{contact.notificationStatus === 'DELIVERED' ? 'Delivered' : 'Ready'}</span>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPinging}
                  onClick={() => handlePing(contact.id)}
                  title="Send a test check-in ping"
                >
                  <Send className={`w-3.5 h-3.5 ${isPinging ? 'animate-spin' : ''}`} />
                  <span className="text-label-sm">
                    {isSuccess ? 'Sent!' : isPinging ? 'Sending...' : 'Test Ping'}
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
