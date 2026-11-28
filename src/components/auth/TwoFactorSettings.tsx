import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';

interface TwoFactorStatus {
  enabled: boolean;
  configured: boolean;
}

interface SetupResponse {
  secret: string;
  otpauthUrl: string;
}

/** Account-level opt-in for real TOTP verification; nothing is enabled until a code is confirmed. */
export function TwoFactorSettings() {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [setup, setSetup] = useState<SetupResponse | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [usePassword, setUsePassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['two-factor-status'],
    queryFn: () => apiRequest<TwoFactorStatus>('/api/auth/2fa/status'),
  });

  const copySecret = async () => {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const startSetup = async () => {
    setError('');
    setBusy(true);
    try {
      const result = await apiRequest<SetupResponse>('/api/auth/2fa/setup', { method: 'POST' });
      setSetup(result);
      setCode('');
    } catch (err: any) {
      setError(err?.message || t.auth.serverErrors.signInFailed);
    } finally {
      setBusy(false);
    }
  };

  const enable = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code)) {
      setError(t.auth.validation.codeInvalid);
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) });
      setSetup(null);
      setCode('');
      showToast(t.auth.twoFactor.setupSuccess, 'success');
      await refetch();
    } catch (err: any) {
      setError(err?.message || t.auth.serverErrors.invalidCode);
    } finally {
      setBusy(false);
    }
  };

  const disable = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (usePassword ? !password : !/^\d{6}$/.test(code)) {
      setError(t.auth.validation.codeInvalid);
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify(usePassword ? { password } : { code }),
      });
      setCode('');
      setPassword('');
      showToast(t.auth.twoFactor.disableSuccess, 'success');
      await refetch();
    } catch (err: any) {
      setError(err?.message || t.auth.serverErrors.invalidCode);
    } finally {
      setBusy(false);
    }
  };

  const enabled = Boolean(data?.enabled);

  return (
    <section className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 text-[14px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 text-[#9A7B2C]" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-[20px] font-semibold text-[#172554]">{t.auth.twoFactor.statusTitle}</h2>
            <p className="mt-0.5 text-[13px] text-[#6B7280]">{t.auth.twoFactor.statusSubtitle}</p>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
            enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-[#FAF8F2] text-[#6B7280]'
          }`}
          role="status"
        >
          {enabled ? t.auth.twoFactor.statusEnabled : t.auth.twoFactor.statusDisabled}
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
          {error}
        </div>
      )}

      {!setup && !enabled && (
        <Button type="button" variant="outline" loading={busy || isLoading} onClick={startSetup}>
          {t.auth.twoFactor.setupButton}
        </Button>
      )}

      {setup && !enabled && (
        <form onSubmit={enable} className="space-y-3">
          <p className="font-semibold text-[#172554]">{t.auth.twoFactor.setupTitle}</p>
          <p className="text-[13px] text-[#6B7280]">{t.auth.twoFactor.setupSubtitle}</p>
          <div className="rounded-lg border border-[#E5E7EB] bg-[#FAF8F2] p-3 break-all font-mono text-[12px] text-[#1F2937]">
            {setup.otpauthUrl}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-medium text-[#6B7280]">{t.auth.twoFactor.secretLabel}:</span>
            <code className="font-mono text-[13px] font-semibold text-[#172554]">{setup.secret}</code>
            <Button type="button" variant="ghost" onClick={copySecret} className="min-h-0 px-2 py-1 text-[12px]">
              <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {copied ? t.auth.twoFactor.copied : t.auth.twoFactor.copySecret}
            </Button>
          </div>
          <Input
            label={t.auth.twoFactor.codeLabel}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]{6}"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className="max-w-[220px] font-mono tracking-[0.3em] text-center"
            disabled={busy}
          />
          <div className="flex gap-2">
            <Button type="submit" loading={busy}>{t.auth.twoFactor.enable}</Button>
            <Button type="button" variant="ghost" onClick={() => setSetup(null)} disabled={busy}>
              {t.common.cancel}
            </Button>
          </div>
        </form>
      )}

      {enabled && (
        <form onSubmit={disable} className="space-y-3 border-t border-[#E5E7EB] pt-4">
          <p className="text-[13px] text-[#6B7280]">{t.auth.twoFactor.disableHint}</p>
          {usePassword ? (
            <Input
              label={t.auth.passwordLabel}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="max-w-sm"
              disabled={busy}
            />
          ) : (
            <Input
              label={t.auth.twoFactor.codeLabel}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="max-w-[220px] font-mono tracking-[0.3em] text-center"
              disabled={busy}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="outline" loading={busy}>{t.auth.twoFactor.disable}</Button>
            <button
              type="button"
              onClick={() => {
                setUsePassword((current) => !current);
                setError('');
              }}
              className="text-[13px] font-semibold text-[#172554] hover:underline"
            >
              {t.auth.twoFactor.passwordInstead}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
