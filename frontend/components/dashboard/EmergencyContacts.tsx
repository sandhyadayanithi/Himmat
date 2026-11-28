'use client';

import React from 'react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { EmergencyContact } from '@/types/hershield';

interface EmergencyContactsProps {
  contacts: EmergencyContact[];
  onManageContacts: () => void;
}

const AVATAR_CLASSES: Record<EmergencyContact['avatarTone'], string> = {
  primary: 'bg-light-primary-container text-light-on-primary-container',
  secondary: 'bg-light-secondary-container text-light-on-secondary-container',
  neutral: 'bg-light-surface-container text-light-on-surface',
};

export function EmergencyContacts({
  contacts,
  onManageContacts,
}: EmergencyContactsProps) {
  return (
    <section className="lg:col-span-2" aria-labelledby="contacts-heading">
      <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <h2
              id="contacts-heading"
              className="font-body text-title-lg text-light-on-surface"
            >
              Emergency Contacts
            </h2>
            <StatusBadge variant="numeric">{contacts.length}</StatusBadge>
          </div>
          <button
            type="button"
            onClick={onManageContacts}
            className="inline-flex items-center gap-1 font-body text-label-md text-light-on-surface-variant hover:text-light-on-surface underline underline-offset-4 shrink-0 cursor-pointer"
          >
            Manage Contacts
          </button>
        </header>

        <div className="divide-y divide-light-outline-variant">
          {contacts.map((contact) => (
            <div
              key={contact.id}
              className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs sm:gap-gutter-md"
            >
              <div className="flex items-center gap-gutter-md">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-body text-label-lg shrink-0 ${AVATAR_CLASSES[contact.avatarTone]}`}
                  aria-hidden="true"
                >
                  {contact.initials}
                </div>
                <div className="flex flex-col">
                  <span className="font-body text-title-md text-light-on-surface">
                    {contact.name}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    {contact.relationship}
                  </span>
                </div>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums pl-14 sm:pl-0">
                {contact.phone}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
