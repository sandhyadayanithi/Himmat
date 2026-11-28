'use client';

import React from 'react';
import Link from 'next/link';
import { LogOut } from 'lucide-react';

interface SidebarProps {
  onClose: () => void;
  onComingSoon: (featureName: string) => void;
  onLogout: () => void;
}

export function Sidebar({ onClose, onComingSoon, onLogout }: SidebarProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden border-t border-light-outline-variant bg-light-surface px-gutter-md py-gutter-md"
    >
      <div className="flex flex-col gap-gutter-xs">
        <Link
          href="/dashboard"
          onClick={onClose}
          className="px-3 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-body text-label-lg"
        >
          Dashboard
        </Link>

        <button
          type="button"
          onClick={() => onComingSoon('Emergency Contacts')}
          className="flex items-center justify-between px-3 py-2 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md text-left cursor-pointer"
        >
          <span>Emergency Contacts</span>
          <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant text-label-sm">
            Coming soon
          </span>
        </button>

        <button
          type="button"
          onClick={() => onComingSoon('Profile')}
          className="flex items-center justify-between px-3 py-2 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-md text-left cursor-pointer"
        >
          <span>Profile</span>
          <span className="px-2 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant text-label-sm">
            Coming soon
          </span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="flex items-center gap-2 px-3 py-2 rounded-md text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md border-t border-light-outline-variant mt-gutter-xs pt-gutter-sm text-left cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-light-on-surface-variant" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </nav>
  );
}
