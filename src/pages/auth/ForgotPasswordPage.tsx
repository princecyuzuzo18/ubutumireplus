import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { CulturalAuthShell } from '../../components/auth/CulturalAuthShell';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';

interface ForgotPasswordResponse {
  ok: boolean;
  emailDeliveryConfigured: boolean;
  message: string;
}

export function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setResult(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t.auth.validation.emailRequired);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<ForgotPasswordResponse>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setResult(res);
    } catch (err: any) {
      setError(err?.message || t.auth.serverErrors.signInFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <CulturalAuthShell mode="recovery">
      <h1 className="type-page text-brand-navy">{t.auth.recovery.title}</h1>
      <p className="mt-1.5 text-[14px] text-brand-muted">{t.auth.recovery.subtitle}</p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 rounded-lg border border-brand-gold/50 bg-brand-beige p-3.5 text-[13px] text-brand-text" role="status">
          <p className="font-semibold text-brand-navy">{t.auth.recovery.requestedTitle}</p>
          <p className="mt-1 text-brand-muted">{result.message}</p>
          {!result.emailDeliveryConfigured && (
            <p className="mt-2 flex items-start gap-2 text-brand-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold-deep" aria-hidden="true" />
              {t.auth.recovery.smtpNote}
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
        <Input
          id="recovery-email"
          label={t.auth.recovery.emailLabel}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error && error === t.auth.validation.emailRequired ? error : undefined}
          disabled={loading}
        />
        <Button type="submit" loading={loading} className="w-full">
          {t.auth.recovery.submit}
        </Button>
      </form>

      <Link
        to="/login"
        className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-navy hover:text-brand-gold-deep"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {t.auth.recovery.backToLogin}
      </Link>
    </CulturalAuthShell>
  );
}
