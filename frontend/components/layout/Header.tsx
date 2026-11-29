'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Sidebar } from '@/components/layout/Sidebar';
import { useIncomingAlerts } from '@/lib/use-incoming-alerts';
import type { UserProfile } from '@/types/hershield';

interface HeaderProps {
  user: UserProfile;
  onLogout: () => void;
  unacknowledgedAlertsCount?: number;
}

const NAV_ITEMS = [
  { href: '/contacts', label: 'Trusted Contacts' },
  { href: '/history', label: 'Safety History' },
  { href: '/alerts', label: 'SOS Alerts', isEmergency: true },
];

export function Header({ user, onLogout, unacknowledgedAlertsCount }: HeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // If unacknowledgedAlertsCount was not passed by parent, use the shared hook
  const { unacknowledgedCount: hookUnacknowledgedCount } = useIncomingAlerts({
    enabled: unacknowledgedAlertsCount === undefined && Boolean(user?.id),
    pollIntervalMs: 15000,
  });

  const effectiveCount =
    unacknowledgedAlertsCount !== undefined ? unacknowledgedAlertsCount : hookUnacknowledgedCount;

  return (
    <header className="sticky top-0 z-30 bg-[#FCFBF7]/95 backdrop-blur-sm border-b-2 border-[#1E1E1E]">
      <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
        <Link
          href="/dashboard"
          className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1E1E] rounded-md"
        >
          <BrandLogo size="sm" />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-2" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href || (item.href === '/alerts' && pathname.startsWith('/alerts'));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3.5 py-1.5 rounded-lg font-body inline-flex items-center gap-1.5 transition-all duration-state-change ease-state-change ${
                  isActive
                    ? 'bg-pastel-butter border-2 border-[#1E1E1E] shadow-editorial-sm text-[#1E1E1E] text-label-lg font-semibold'
                    : 'text-light-on-surface-variant hover:text-[#1E1E1E] hover:bg-light-surface-container text-label-md border-2 border-transparent'
                }`}
              >
                {item.isEmergency && (
                  <Bell
                    className={`w-4 h-4 transition-colors ${
                      effectiveCount > 0 ? 'text-sos-coral animate-pulse' : 'text-[#1E1E1E]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{item.label}</span>
                {item.isEmergency && effectiveCount > 0 && (
                  <span
                    className="ml-1 px-1.5 py-0.2 rounded-full bg-sos-coral text-white font-mono text-[11px] font-bold border border-[#1E1E1E] leading-tight animate-pulse"
                    aria-label={`${effectiveCount} unacknowledged emergency alerts`}
                  >
                    {effectiveCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Avatar + Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/profile"
            className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-light-surface-container transition-colors duration-state-change ease-state-change"
          >
            <div
              className="w-8 h-8 rounded-full bg-pastel-lavender text-[#1E1E1E] flex items-center justify-center font-body text-label-sm font-bold border-2 border-[#1E1E1E]"
              aria-hidden="true"
            >
              {user.initials}
            </div>
            <span className="hidden sm:inline font-body text-label-md font-medium text-[#1E1E1E]">
              {user.name}
            </span>
          </Link>

          <button
            type="button"
            onClick={onLogout}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border-2 border-[#1E1E1E] shadow-editorial-sm text-[#1E1E1E] hover:bg-light-surface-container-low active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#1E1E1E]" aria-hidden="true" />
            <span className="font-body text-label-md font-semibold">Logout</span>
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white border-2 border-[#1E1E1E] shadow-editorial-sm text-[#1E1E1E] hover:bg-light-surface-container-low cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <>
                <Menu className="w-5 h-5" aria-hidden="true" />
                {effectiveCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-sos-coral rounded-full border border-[#1E1E1E] animate-pulse" />
                )}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <Sidebar
          unacknowledgedAlertsCount={effectiveCount}
          onClose={() => setMobileMenuOpen(false)}
          onLogout={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
        />
      )}
    </header>
  );
}
