import React from 'react';

interface StatusBadgeProps {
  variant?: 'active' | 'inactive' | 'numeric';
  children: React.ReactNode;
  className?: string;
}

export function StatusBadge({
  variant = 'inactive',
  children,
  className = '',
}: StatusBadgeProps) {
  if (variant === 'numeric') {
    return (
      <span
        role="status"
        className={`inline-flex items-center justify-center min-w-[24px] h-6 px-2 rounded-full bg-light-primary-container text-light-on-primary-container font-body text-label-sm tabular-nums ${className}`}
      >
        {children}
      </span>
    );
  }

  const isActive = variant === 'active';

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border font-body text-label-sm tracking-wide transition-colors duration-state-change ease-state-change ${
        isActive
          ? 'bg-success-tint border-light-secondary text-on-success-tint'
          : 'bg-light-surface-container border-light-outline-variant text-light-on-surface-variant'
      } ${className}`}
    >
      <span
        className={`w-2.5 h-2.5 rounded-full ${
          isActive ? 'bg-success' : 'bg-light-outline'
        }`}
        aria-hidden="true"
      />
      <span>{children}</span>
    </span>
  );
}
