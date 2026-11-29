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
        className={`inline-flex items-center justify-center min-w-[24px] h-6 px-2.5 rounded-full bg-pastel-butter border border-[#1E1E1E] text-[#1E1E1E] font-mono text-label-sm font-semibold tabular-nums ${className}`}
      >
        {children}
      </span>
    );
  }

  const isActive = variant === 'active';

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border-2 border-[#1E1E1E] font-body text-label-sm font-semibold tracking-wide transition-colors duration-state-change ease-state-change ${
        isActive
          ? 'bg-pastel-mint text-[#1E1E1E]'
          : 'bg-white text-light-on-surface-variant'
      } ${className}`}
    >
      <span
        className={`w-2.5 h-2.5 rounded-full border border-[#1E1E1E] ${
          isActive ? 'bg-success animate-pulse' : 'bg-light-outline-variant'
        }`}
        aria-hidden="true"
      />
      <span>{children}</span>
    </span>
  );
}
