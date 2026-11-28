'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';

interface SidebarProps {
  onClose: () => void;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/contacts', label: 'Emergency Contacts' },
  { href: '/profile', label: 'Profile' },
];

export function Sidebar({ onClose, onLogout }: SidebarProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden border-t border-light-outline-variant bg-light-surface px-gutter-md py-gutter-md"
    >
      <div className="flex flex-col gap-gutter-xs">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-2 rounded-md font-body ${
                isActive
                  ? 'bg-light-primary-container text-light-on-primary-container text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low text-label-md'
              }`}
            >
              {item.label}
            </Link>
          );
        })}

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
