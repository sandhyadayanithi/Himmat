import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
}

export function BrandLogo({ size = 'md', showText = true }: BrandLogoProps) {
  const boxSize = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const svgSize = size === 'sm' ? 20 : 22;
  const textSize = size === 'sm' ? 'text-title-lg' : 'text-headline-md tracking-tight';

  return (
    <div className="flex items-center gap-gutter-sm shrink-0">
      <div
        className={`${boxSize} rounded-md bg-light-primary flex items-center justify-center shadow-sm`}
        aria-hidden="true"
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2.5L4.5 5.8V11.4C4.5 16.35 7.7 20.95 12 22.5C16.3 20.95 19.5 16.35 19.5 11.4V5.8L12 2.5Z"
            stroke="#242424"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 12.2L11.2 13.9L14.8 10.3"
            stroke="#242424"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {showText && (
        <span className={`font-headline ${textSize} text-light-on-surface`}>
          HERShield
        </span>
      )}
    </div>
  );
}
