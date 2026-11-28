import React from 'react';
import { Check } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface PasswordStrengthProps {
  value: string;
  compact?: boolean;
}

/** Live, accessible feedback derived from the same rules enforced by the server. */
export function PasswordStrength({ value, compact = false }: PasswordStrengthProps) {
  const { t } = useLanguage();
  const checks = {
    length: value.length >= 8,
    uppercase: /[A-Z]/.test(value),
    number: /[0-9]/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const labels = [
    t.auth.strength.weak,
    t.auth.strength.weak,
    t.auth.strength.fair,
    t.auth.strength.good,
    t.auth.strength.strong,
  ];
  const barColor =
    score <= 1
      ? 'bg-red-500'
      : score === 2
        ? 'bg-amber-500'
        : score === 3
          ? 'bg-brand-gold'
          : 'bg-emerald-600';

  if (!value) return null;

  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div
          role="meter"
          aria-label={t.auth.strength.label}
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={score}
          className="flex flex-1 gap-1"
        >
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={`h-1.5 flex-1 rounded-full ${step <= score ? barColor : 'bg-brand-line'}`}
            />
          ))}
        </div>
        <span className="text-[12px] font-semibold text-brand-muted">{labels[score]}</span>
      </div>
      {!compact && (
        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-brand-muted">
          {(Object.keys(checks) as (keyof typeof checks)[]).map((key) => (
            <li key={key} className="flex items-center gap-1">
              <Check className={`h-3 w-3 ${checks[key] ? 'text-emerald-600' : 'text-brand-line'}`} aria-hidden="true" />
              {t.auth.strength[key]}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
