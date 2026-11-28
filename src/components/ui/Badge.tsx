import React from 'react';

export type BadgeTone = 'neutral' | 'navy' | 'gold' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-brand-text border-brand-line',
  navy: 'bg-brand-navy text-white border-brand-navy',
  gold: 'bg-brand-beige text-brand-gold-ink border-brand-gold/50',
  success: 'bg-emerald-50 text-[#124B3A] border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[12px] font-semibold tracking-tight whitespace-nowrap ${TONE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
