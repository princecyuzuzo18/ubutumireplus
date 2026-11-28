import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load content',
  message = 'Something went wrong while fetching your data. Please try again.',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="bg-white rounded-xl border border-red-200 p-8 text-center max-w-lg mx-auto"
    >
      <div className="mx-auto w-11 h-11 rounded-full bg-red-50 flex items-center justify-center text-red-600">
        <AlertCircle className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 font-serif text-lg font-semibold text-brand-navy">{title}</h3>
      <p className="mt-1 text-[14px] text-brand-muted">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try Again
          </Button>
        </div>
      )}
    </div>
  );
}
