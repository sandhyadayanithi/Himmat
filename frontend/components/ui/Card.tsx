import React from 'react';

type CardVariant = 'elevated' | 'outlined' | 'filled' | 'active';

interface CardProps {
  variant?: CardVariant;
  className?: string;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  elevated: 'bg-white border-2 border-[#1E1E1E] shadow-editorial',
  outlined: 'bg-white border-2 border-[#1E1E1E] shadow-editorial-sm',
  filled: 'bg-pastel-butter/75 border-2 border-[#1E1E1E] shadow-editorial-sm',
  active: 'bg-pastel-mint/60 border-2 border-[#1E1E1E] shadow-editorial',
};

export function Card({
  variant = 'elevated',
  className = '',
  children,
}: CardProps) {
  return (
    <article
      className={`rounded-xl transition-all duration-state-change ease-state-change ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </article>
  );
}
