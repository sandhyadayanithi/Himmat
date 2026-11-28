'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Sidebar } from '@/components/layout/Sidebar';
import type { UserProfile } from '@/types/hershield';

interface HeaderProps {
  user: UserProfile;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/contacts', label: 'Emergency Contacts' },
  { href: '/profile', label: 'Profile' },
];

export function Header({ user, onLogout }: HeaderProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant">
      <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
        <Link
          href="/dashboard"
          className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-on-surface rounded-md"
        >
          <BrandLogo size="sm" />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-gutter-xs" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3.5 py-2 rounded-md font-body transition-colors duration-state-change ease-state-change ${
                  isActive
                    ? 'bg-light-primary-container text-light-on-primary-container text-label-lg'
                    : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low text-label-md'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User Avatar, Name & Logout */}
        <div className="flex items-center gap-gutter-sm sm:gap-gutter-md">
          <Link
            href="/profile"
            className="flex items-center gap-gutter-sm rounded-md px-1.5 py-1 hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
          >
            <div
              className="w-8 h-8 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-body text-label-sm border border-light-outline-variant"
              aria-hidden="true"
            >
              {user.initials}
            </div>
            <span className="hidden sm:inline font-body text-label-md text-light-on-surface">
              {user.name}
            </span>
          </Link>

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
          onLogout={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
        />
      )}
    </header>
  );
}
