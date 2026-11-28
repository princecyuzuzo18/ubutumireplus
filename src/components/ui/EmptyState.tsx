import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="bg-white rounded-xl border border-brand-line p-8 sm:p-12 text-center max-w-xl mx-auto">
      <div className="mx-auto w-12 h-12 rounded-full bg-brand-ivory border border-brand-gold/40 flex items-center justify-center text-brand-navy">
        {icon || <Inbox className="w-5 h-5 text-brand-gold-deep" aria-hidden="true" />}
      </div>
      <h3 className="mt-4 font-serif text-xl font-semibold text-brand-navy">{title}</h3>
      {description && <p className="mt-1.5 text-[14px] text-brand-muted max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
