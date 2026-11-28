import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'icon';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-light-primary text-light-on-primary hover:bg-light-primary-hover shadow-sm',
  secondary:
    'bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low',
  danger: 'bg-danger text-light-surface hover:opacity-90 shadow-sm',
  ghost:
    'bg-transparent text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low',
  icon: 'bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low w-9 h-9 p-0',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-label-md',
  md: 'px-gutter-lg py-3 text-label-lg',
  lg: 'px-gutter-xl py-3.5 text-label-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const sizeClass = variant === 'icon' ? '' : SIZE_CLASSES[size];
  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-gutter-sm rounded-md font-body transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-on-surface focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${VARIANT_CLASSES[variant]} ${sizeClass} ${widthClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
