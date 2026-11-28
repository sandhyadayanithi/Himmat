'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Sidebar } from '@/components/layout/Sidebar';
import type { UserProfile } from '@/types/hershield';

interface HeaderProps {
  user: UserProfile;
  onLogout: () => void;
  onComingSoon: (featureName: string) => void;
}

export function Header({ user, onLogout, onComingSoon }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant">
      <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
        <Link href="/dashboard" className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-on-surface rounded-md">
          <BrandLogo size="sm" />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-gutter-xs" aria-label="Primary navigation">
          <Link
            href="/dashboard"
            aria-current="page"
            className="px-3.5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-body text-label-lg"
          >
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => onComingSoon('Emergency Contacts')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md transition-colors duration-state-change ease-state-change cursor-pointer"
          >
            <span>Emergency Contacts</span>
            <span className="px-1.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
              Soon
            </span>
          </button>
          <button
            type="button"
            onClick={() => onComingSoon('Profile')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md transition-colors duration-state-change ease-state-change cursor-pointer"
          >
            <span>Profile</span>
            <span className="px-1.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-body text-label-sm">
              Soon
            </span>
          </button>
        </nav>

        {/* User Avatar, Name & Logout */}
        <div className="flex items-center gap-gutter-sm sm:gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div
              className="w-8 h-8 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-body text-label-sm border border-light-outline-variant"
              aria-hidden="true"
            >
              {user.initials}
            </div>
            <span className="hidden sm:inline font-body text-label-md text-light-on-surface">
              {user.name}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-light-on-surface-variant" aria-hidden="true" />
            <span className="font-body text-label-md">Logout</span>
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <Sidebar
          onClose={() => setMobileMenuOpen(false)}
          onComingSoon={(feature) => {
            onComingSoon(feature);
            setMobileMenuOpen(false);
          }}
          onLogout={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
        />
      )}
    </header>
  );
}
