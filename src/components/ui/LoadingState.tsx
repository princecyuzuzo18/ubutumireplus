import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingStateProps {
  message?: string;
  compact?: boolean;
}

export function LoadingState({ message = 'Loading...', compact = false }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-8' : 'py-16 bg-white rounded-xl border border-brand-line'
      }`}
    >
      <Loader2 className="w-6 h-6 text-brand-navy animate-spin" aria-hidden="true" />
      <p className="mt-3 text-[14px] text-brand-muted font-medium">{message}</p>
    </div>
  );
}
