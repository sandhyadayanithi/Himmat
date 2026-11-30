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
    'bg-pineapple-yellow text-[#1E1E1E] border-2 border-[#1E1E1E] shadow-editorial-sm hover:bg-light-primary-hover active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  secondary:
    'bg-white text-[#1E1E1E] border-2 border-[#1E1E1E] shadow-editorial-sm hover:bg-light-surface-container-low active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  danger:
    'bg-sos-coral text-white border-2 border-[#1E1E1E] shadow-editorial-sm hover:bg-[#d63b40] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  ghost:
    'bg-transparent text-light-on-surface-variant hover:text-[#1E1E1E] hover:bg-light-surface-container',
  icon: 'bg-white border-2 border-[#1E1E1E] text-[#1E1E1E] hover:bg-light-surface-container-low w-9 h-9 p-0 shadow-editorial-sm',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-1.5 text-label-md font-semibold',
  md: 'px-gutter-lg py-2.5 text-label-lg font-semibold',
  lg: 'px-gutter-xl py-3.5 text-label-lg font-bold',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  disabled,
  ...props
}: ButtonProps) {
  const sizeClass = variant === 'icon' ? '' : SIZE_CLASSES[size];
  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-gutter-sm rounded-lg font-body transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1E1E] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none ${
        disabled ? 'cursor-not-allowed' : 'cursor-pointer'
      } ${VARIANT_CLASSES[variant]} ${sizeClass} ${widthClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
