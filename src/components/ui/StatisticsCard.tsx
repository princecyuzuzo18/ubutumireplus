import React from 'react';

interface StatisticsCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: React.ReactNode;
  accent?: 'navy' | 'gold' | 'emerald' | 'rose';
}

const ACCENT_BORDER: Record<NonNullable<StatisticsCardProps['accent']>, string> = {
  navy: 'border-t-2 border-t-brand-navy',
  gold: 'border-t-2 border-t-brand-gold',
  emerald: 'border-t-2 border-t-[#124B3A]',
  rose: 'border-t-2 border-t-[#A85D70]',
};

export function StatisticsCard({ label, value, helper, icon, accent = 'navy' }: StatisticsCardProps) {
  return (
    <div
      className={`bg-white rounded-xl border border-brand-line ${ACCENT_BORDER[accent]} p-4 sm:p-5 shadow-2xs`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-brand-muted truncate">{label}</span>
        {icon && <span className="text-brand-navy/80 shrink-0">{icon}</span>}
      </div>
      <div className="mt-2 font-mono text-2xl sm:text-[26px] font-bold text-brand-navy tabular-nums tracking-tight">
        {value}
      </div>
      {helper && <p className="mt-1 text-[12px] text-brand-muted">{helper}</p>}
    </div>
  );
}
