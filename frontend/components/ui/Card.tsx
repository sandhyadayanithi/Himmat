import React from 'react';

type CardVariant = 'elevated' | 'outlined' | 'filled' | 'active';

interface CardProps {
  variant?: CardVariant;
  className?: string;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  elevated: 'bg-light-surface border border-light-outline-variant shadow-sm',
  outlined: 'bg-light-surface border border-light-outline-variant shadow-sm',
  filled: 'bg-light-primary-container border border-light-outline-variant',
  active: 'bg-light-secondary-container border border-light-secondary shadow-sm',
};

export function Card({
  variant = 'elevated',
  className = '',
  children,
}: CardProps) {
  return (
    <article
      className={`rounded-lg transition-colors duration-state-change ease-state-change ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </article>
  );
}
