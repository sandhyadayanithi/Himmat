import React from 'react';

/**
 * Humaaans-inspired flat editorial illustration for HERShield.
 * Represents calm, human-centered protection with pastel shapes and crisp ink outlines.
 */
export function SafetyHeroIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Soft Pastel Backdrop Shapes */}
      <circle cx="115" cy="76" r="58" fill="#E7D8FF" stroke="#1E1E1E" strokeWidth="2" />
      <rect
        x="24"
        y="32"
        width="44"
        height="44"
        rx="12"
        transform="rotate(-10 24 32)"
        fill="#C9F2A8"
        stroke="#1E1E1E"
        strokeWidth="2"
      />
      <circle cx="182" cy="40" r="14" fill="#FFE885" stroke="#1E1E1E" strokeWidth="2" />

      {/* Protective Soundwave Rings */}
      <path
        d="M168 62C176 70 176 84 168 92"
        stroke="#1E1E1E"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M177 54C189 66 189 88 177 100"
        stroke="#1E1E1E"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="3 4"
      />

      {/* Character Torso / Coat */}
      <path
        d="M78 134C78 108 92 96 115 96C138 96 152 108 152 134H78Z"
        fill="#F4C542"
        stroke="#1E1E1E"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Hair Back */}
      <path
        d="M95 56C95 42 104 34 116 34C128 34 137 43 137 58V76C137 82 132 88 126 88H104C98 88 95 82 95 76V56Z"
        fill="#1E1E1E"
      />
      {/* Face */}
      <circle cx="115" cy="60" r="16" fill="#FFD9B8" stroke="#1E1E1E" strokeWidth="2" />
      {/* Calm Smile & Eyes */}
      <circle cx="110" cy="58" r="1.6" fill="#1E1E1E" />
      <circle cx="121" cy="58" r="1.6" fill="#1E1E1E" />
      <path
        d="M111 65C113 67.5 118 67.5 120 65"
        stroke="#1E1E1E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Hair Fringe */}
      <path
        d="M99 56C103 46 113 44 123 48C127 49.5 130 53 131 56C124 52 111 51 99 56Z"
        fill="#1E1E1E"
      />

      {/* Floating Shield Badge */}
      <g transform="translate(32, 82)">
        <rect
          x="0"
          y="0"
          width="46"
          height="46"
          rx="12"
          fill="#FFFFFF"
          stroke="#1E1E1E"
          strokeWidth="2"
        />
        <path
          d="M23 11L13 15.5V22.5C13 28.8 17.3 34.4 23 36.2C28.7 34.4 33 28.8 33 22.5V15.5L23 11Z"
          fill="#C9F2A8"
          stroke="#1E1E1E"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 23.5L22 26L27 21"
          stroke="#1E1E1E"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
