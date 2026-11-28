import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'white' | 'ivory' | 'beige';
}

const PAD_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const TONE_MAP = {
  white: 'bg-white border-brand-line',
  ivory: 'bg-brand-ivory border-[#E5DEC9]',
  beige: 'bg-brand-beige border-[#E2D9C5]',
};

export function Card({ padding = 'md', tone = 'white', className = '', children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-xl border shadow-2xs ${TONE_MAP[tone]} ${PAD_MAP[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
