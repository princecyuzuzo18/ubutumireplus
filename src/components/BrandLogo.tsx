import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  showMark?: boolean;
  className?: string;
}

export function BrandLogo({ variant = 'dark', showMark = true, className = '' }: BrandLogoProps) {
  const textColor = variant === 'light' ? 'text-white' : 'text-brand-navy';
  const strokeColor = variant === 'light' ? 'var(--color-gold)' : 'var(--color-navy)';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      {showMark && (
        <svg
          width="28"
          height="28"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2.5" y="6" width="27" height="20" rx="3" stroke={strokeColor} strokeWidth="2" />
          <path d="M3.5 7.5L16 17L28.5 7.5" stroke={strokeColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16" cy="17" r="3.6" fill="var(--color-gold)" />
        </svg>
      )}
      <span className={`font-serif text-xl font-bold tracking-tight ${textColor}`}>
        UBUTUMIRE <span className="text-brand-gold">PLUS</span>
      </span>
    </span>
  );
}
