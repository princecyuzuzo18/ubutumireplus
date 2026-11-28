import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { CulturalAuthShell } from '../../components/auth/CulturalAuthShell';
import { SocialLoginButtons } from '../../components/auth/SocialLoginButtons';
import { TwoFactorForm } from '../../components/auth/TwoFactorForm';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import { localizeAuthError } from '../../utils/authMessages';
import type { AuthUser } from '../../types';

export function LoginPage() {
  const { t } = useLanguage();
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const resetSuccess = Boolean((location.state as { passwordReset?: boolean } | null)?.passwordReset);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);

  const { data: adminStatus } = useQuery({
    queryKey: ['admin-setup-status'],
    queryFn: () => apiRequest<{ needsAdminSetup: boolean }>('/api/auth/admin-setup-status'),
  });

  const oauthError = searchParams.get('error') === 'oauth_failed' ? t.auth.serverErrors.oauthFailed : '';

  const completeSignIn = (user: AuthUser) => {
    showToast(`${t.auth.culture.welcomeToast}, ${user.firstName}!`, 'success');
    navigate(user.roles.includes('super_admin') ? '/admin' : '/dashboard');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!identifier.trim()) {
      setError(t.auth.validation.identifierRequired);
      return;
    }
    if (!password) {
      setError(t.auth.validation.passwordRequired);
      return;
    }

    setLoading(true);
    try {
      const result = await login(identifier.trim(), password, rememberMe);
      if ('twoFactorRequired' in result) {
        setChallengeToken(result.challengeToken);
      } else {
        completeSignIn(result.user);
      }
    } catch (err: any) {
      setError(localizeAuthError(err, t.auth.serverErrors, t.auth.serverErrors.signInFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <CulturalAuthShell mode="login">
      {adminStatus?.needsAdminSetup && (
        <div className="mb-5 rounded-xl border border-brand-gold bg-brand-beige p-4 text-[13px] text-brand-navy flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-brand-gold-deep shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t.auth.setupNotice.title}</p>
            <p className="mt-0.5 text-brand-muted">
              {t.auth.setupNotice.body}{' '}
              <Link to="/admin-setup" className="font-semibold text-brand-navy underline">
                {t.auth.setupNotice.link}
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      {challengeToken ? (
        <TwoFactorForm
          challengeToken={challengeToken}
          onSuccess={completeSignIn}
          onBack={() => {
            setChallengeToken(null);
            setPassword('');
          }}
        />
      ) : (
        <>
          <h1 className="type-page text-brand-navy">{t.auth.welcomeBack}</h1>
          <p className="mt-1.5 text-[14px] text-brand-muted">{t.auth.loginSubtitle}</p>

          {(error || oauthError) && (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
              {error || oauthError}
            </div>
          )}

          {resetSuccess && !error && (
            <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-800">
              {t.auth.recovery.success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
            <Input
              id="identifier"
              label={t.auth.identifierLabel}
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={t.auth.identifierPlaceholder}
              disabled={loading}
            />

            <div>
              <label htmlFor="password" className="block text-[14px] font-medium text-brand-text mb-1.5">
                {t.auth.passwordLabel}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={loading}
                  className="w-full min-h-[42px] pl-3.5 pr-10 py-2 text-[15px] rounded-lg border border-brand-line bg-white text-brand-text placeholder:text-brand-muted/70 focus:outline-none focus:border-brand-navy disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-navy cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 text-[13px]">
              <label className="inline-flex items-center gap-2 text-brand-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(event) => setRememberMe(event.target.checked)}
                  disabled={loading}
                  className="rounded border-brand-line text-brand-navy accent-brand-navy focus:ring-brand-gold"
                />
                <span>{t.auth.rememberMe}</span>
              </label>
              <Link to="/forgot-password" className="font-semibold text-brand-navy hover:text-brand-gold-deep">
                {t.auth.forgotPassword}
              </Link>
            </div>

            <Button type="submit" loading={loading} className="w-full">
              {t.auth.signInBtn}
            </Button>
          </form>

          <SocialLoginButtons />

          <p className="mt-6 text-center text-[13px] text-brand-muted">
            {t.auth.noAccount}{' '}
            <Link to="/register" className="font-semibold text-brand-navy hover:underline">
              {t.nav.register}
            </Link>
          </p>
        </>
      )}
    </CulturalAuthShell>
  );
}
