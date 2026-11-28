import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

interface Providers {
  google: boolean;
  microsoft: boolean;
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="8" height="8" fill="#F25022" />
      <rect x="11" y="1" width="8" height="8" fill="#7FBA00" />
      <rect x="1" y="11" width="8" height="8" fill="#00A4EF" />
      <rect x="11" y="11" width="8" height="8" fill="#FFB900" />
    </svg>
  );
}

/**
 * Social options are rendered only when the server reports a fully configured
 * provider. Unconfigured providers never appear as decorative buttons.
 */
export function SocialLoginButtons() {
  const { t } = useLanguage();
  const { data } = useQuery({
    queryKey: ['auth-providers'],
    queryFn: () => apiRequest<Providers>('/api/auth/providers'),
    staleTime: 5 * 60_000,
  });

  const google = Boolean(data?.google);
  const microsoft = Boolean(data?.microsoft);
  if (!google && !microsoft) return null;

  return (
    <div className="mt-5">
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-brand-line" />
        <span className="text-[12px] text-brand-muted">{t.auth.social.divider}</span>
        <span className="h-px flex-1 bg-brand-line" />
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {google && (
          <button
            type="button"
            onClick={() => {
              window.location.href = '/api/auth/google/start';
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-brand-line bg-white px-4 py-2 text-[14px] font-medium text-brand-text transition-colors hover:border-brand-navy/40 hover:bg-brand-cream"
          >
            <span className="font-bold text-[#4285F4]" aria-hidden="true">G</span>
            {t.auth.social.google}
          </button>
        )}
        {microsoft && (
          <button
            type="button"
            onClick={() => {
              window.location.href = '/api/auth/microsoft/start';
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-brand-line bg-white px-4 py-2 text-[14px] font-medium text-brand-text transition-colors hover:border-brand-navy/40 hover:bg-brand-cream"
          >
            <MicrosoftMark />
            {t.auth.social.microsoft}
          </button>
        )}
      </div>
    </div>
  );
}
