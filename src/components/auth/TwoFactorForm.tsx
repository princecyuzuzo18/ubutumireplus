import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { localizeAuthError } from '../../utils/authMessages';
import type { AuthUser } from '../../types';

interface TwoFactorFormProps {
  challengeToken: string;
  onSuccess: (user: AuthUser) => void;
  onBack: () => void;
}

export function TwoFactorForm({ challengeToken, onSuccess, onBack }: TwoFactorFormProps) {
  const { t } = useLanguage();
  const { verifyTwoFactor } = useAuth();
  const { showToast } = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code)) {
      setError(t.auth.validation.codeInvalid);
      return;
    }
    setLoading(true);
    try {
      const user = await verifyTwoFactor(challengeToken, code);
      showToast(`${t.auth.culture.welcomeToast}, ${user.firstName}!`, 'success');
      onSuccess(user);
    } catch (err: any) {
      setError(localizeAuthError(err, t.auth.serverErrors, t.auth.serverErrors.invalidCode));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center gap-2 text-brand-gold-deep">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em]">{t.auth.twoFactor.eyebrow}</span>
      </div>
      <h1 className="type-page text-brand-navy">{t.auth.twoFactor.title}</h1>
      <p className="mt-1.5 text-[14px] text-brand-muted">{t.auth.twoFactor.subtitle}</p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
        <Input
          id="two-factor-code"
          label={t.auth.twoFactor.codeLabel}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          className="font-mono tracking-[0.35em] text-center"
          disabled={loading}
        />
        <p className="text-[12px] text-brand-muted">{t.auth.twoFactor.help}</p>
        <Button type="submit" loading={loading} className="w-full">
          {t.auth.twoFactor.verify}
        </Button>
      </form>

      <button
        type="button"
        onClick={onBack}
        disabled={loading}
        className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-navy hover:text-brand-gold-deep disabled:opacity-60"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {t.auth.twoFactor.back}
      </button>
    </div>
  );
}
