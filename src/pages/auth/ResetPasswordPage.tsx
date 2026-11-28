import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { CulturalAuthShell } from '../../components/auth/CulturalAuthShell';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiRequest } from '../../services/api';
import { localizeAuthError } from '../../utils/authMessages';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!token.trim()) {
      setError(t.auth.serverErrors.invalidToken);
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError(t.auth.validation.passwordMin + ' · ' + t.auth.validation.passwordUpper + ' · ' + t.auth.validation.passwordNumber);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t.auth.recovery.mismatch);
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      navigate('/login', { state: { passwordReset: true } });
    } catch (err: any) {
      setError(localizeAuthError(err, t.auth.serverErrors, t.auth.serverErrors.invalidToken));
    } finally {
      setLoading(false);
    }
  };

  return (
    <CulturalAuthShell mode="recovery">
      <h1 className="type-page text-brand-navy">{t.auth.recovery.resetTitle}</h1>
      <p className="mt-1.5 text-[14px] text-brand-muted">{t.auth.recovery.resetSubtitle}</p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
        <Input
          id="reset-token"
          label={t.auth.recovery.tokenLabel}
          type="text"
          autoComplete="off"
          required
          value={token}
          onChange={(event) => setToken(event.target.value)}
          className="font-mono text-[13px]"
          disabled={loading}
        />

        <div>
          <label htmlFor="new-password" className="block text-[14px] font-medium text-brand-text mb-1.5">
            {t.auth.recovery.newPasswordLabel}
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              disabled={loading}
              className="w-full min-h-[42px] pl-3.5 pr-10 py-2 text-[15px] rounded-lg border border-brand-line bg-white text-brand-text focus:outline-none focus:border-brand-navy disabled:opacity-60"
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
          <PasswordStrength value={newPassword} />
        </div>

        <Input
          id="confirm-new-password"
          label={t.auth.recovery.confirmLabel}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={newPassword && confirmPassword && newPassword !== confirmPassword ? t.auth.recovery.mismatch : undefined}
          disabled={loading}
        />

        <Button type="submit" loading={loading} className="w-full">
          {t.auth.recovery.submitReset}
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
