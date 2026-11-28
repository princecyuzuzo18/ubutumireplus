import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Language } from '../types';

interface LanguageSwitcherProps {
  compact?: boolean;
  tone?: 'light' | 'dark';
}

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'rw', label: 'RW' },
  { code: 'fr', label: 'FR' },
];

export function LanguageSwitcher({ compact = false, tone = 'light' }: LanguageSwitcherProps) {
  const { lang, setLang } = useLanguage();

  const wrapperStyle =
    tone === 'dark' ? 'border-white/20 bg-white/10' : 'border-brand-line bg-white';

  const buttonClass = (code: Language) => {
    const active = lang === code;
    if (active) {
      return tone === 'dark'
        ? 'bg-brand-gold text-brand-navy'
        : 'bg-brand-navy text-white';
    }
    return tone === 'dark'
      ? 'text-slate-200 hover:text-white'
      : 'text-brand-muted hover:text-brand-navy';
  };

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 text-xs ${wrapperStyle}`}
      role="group"
      aria-label="Language selector"
    >
      {!compact && (
        <Globe
          className={`w-3.5 h-3.5 ml-1.5 mr-0.5 ${tone === 'dark' ? 'text-brand-gold' : 'text-brand-muted'}`}
          aria-hidden="true"
        />
      )}
      {LANGUAGES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={`min-h-[44px] min-w-[44px] rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${buttonClass(code)}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
