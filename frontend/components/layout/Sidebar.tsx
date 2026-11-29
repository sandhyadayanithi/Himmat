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
  { href: '/contacts', label: 'Trusted Contacts' },
  { href: '/profile', label: 'Profile' },
];

export function Sidebar({ onClose, onLogout }: SidebarProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden border-t-2 border-[#1E1E1E] bg-[#FCFBF7] px-gutter-md py-gutter-md"
    >
      <div className="flex flex-col gap-2">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3.5 py-2.5 rounded-lg font-body ${
                isActive
                  ? 'bg-pastel-butter border-2 border-[#1E1E1E] shadow-editorial-sm text-[#1E1E1E] text-label-lg font-semibold'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container text-label-md'
              }`}
            >
              {item.label}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onLogout}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-[#1E1E1E] hover:bg-light-surface-container font-body text-label-md font-semibold border-t-2 border-light-outline-variant mt-1 pt-3 text-left cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    </nav>
  );
}
