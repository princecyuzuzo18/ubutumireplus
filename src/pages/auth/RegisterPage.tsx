import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff } from 'lucide-react';
import { CulturalAuthShell } from '../../components/auth/CulturalAuthShell';
import { PasswordStrength } from '../../components/auth/PasswordStrength';
import { SocialLoginButtons } from '../../components/auth/SocialLoginButtons';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import type { TranslationDict } from '../../locales/en';
import { localizeAuthError } from '../../utils/authMessages';

type ValidationCopy = TranslationDict['auth']['validation'];

function createRegisterSchema(v: ValidationCopy) {
  return z
    .object({
      firstName: z.string().trim().min(2, v.firstNameRequired),
      lastName: z.string().trim().min(2, v.lastNameRequired),
      email: z.string().trim().email(v.emailRequired),
      phone: z.string().trim().min(8, v.phoneRequired),
      country: z.string().trim().min(2, v.countryRequired),
      preferredLanguage: z.enum(['en', 'rw', 'fr']),
      organizationName: z.string().trim().optional(),
      password: z
        .string()
        .min(8, v.passwordMin)
        .regex(/[A-Z]/, v.passwordUpper)
        .regex(/[0-9]/, v.passwordNumber),
      confirmPassword: z.string(),
      acceptTerms: z.boolean().refine((value) => value === true, v.termsRequired),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: v.passwordMismatch,
      path: ['confirmPassword'],
    });
}

type RegisterFormData = z.infer<ReturnType<typeof createRegisterSchema>>;

export function RegisterPage() {
  const { t, lang } = useLanguage();
  const { register: registerUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [showPass, setShowPass] = useState(false);
  const [serverError, setServerError] = useState('');

  const schema = useMemo(() => createRegisterSchema(t.auth.validation), [t.auth.validation]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      country: 'Rwanda',
      preferredLanguage: lang,
      acceptTerms: false,
    },
  });
  const watchPassword = watch('password') || '';

  const onSubmit = async (values: RegisterFormData) => {
    setServerError('');
    try {
      await registerUser({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        phone: values.phone,
        country: values.country,
        preferredLanguage: values.preferredLanguage,
        organizationName: values.organizationName || undefined,
        password: values.password,
        acceptTerms: true,
      });
      showToast(t.auth.culture.accountCreatedToast, 'success');
      navigate('/dashboard/onboarding');
    } catch (err: any) {
      setServerError(localizeAuthError(err, t.auth.serverErrors, t.auth.serverErrors.registrationFailed));
    }
  };

  return (
    <CulturalAuthShell mode="register">
      <h1 className="type-page text-brand-navy">{t.auth.createAccountTitle}</h1>
      <p className="mt-1.5 text-[14px] text-brand-muted">{t.auth.createAccountSubtitle}</p>

      {serverError && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" aria-busy={isSubmitting}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t.auth.firstName}
            required
            {...register('firstName')}
            error={errors.firstName?.message}
          />
          <Input
            label={t.auth.lastName}
            required
            {...register('lastName')}
            error={errors.lastName?.message}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t.auth.email}
            type="email"
            required
            {...register('email')}
            error={errors.email?.message}
          />
          <Input
            label={t.auth.phone}
            required
            placeholder="+250 788 123 456"
            {...register('phone')}
            error={errors.phone?.message}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select label={t.auth.country} required {...register('country')}>
            <option value="Rwanda">Rwanda</option>
            <option value="Uganda">Uganda</option>
            <option value="Kenya">Kenya</option>
            <option value="Tanzania">Tanzania</option>
            <option value="Burundi">Burundi</option>
            <option value="DR Congo">DR Congo</option>
            <option value="Other">Other</option>
          </Select>
          <Select label={t.auth.preferredLanguage} {...register('preferredLanguage')}>
            <option value="en">English</option>
            <option value="rw">Kinyarwanda</option>
            <option value="fr">Français</option>
          </Select>
        </div>

        <Input
          label={t.auth.organizationName}
          placeholder={t.auth.organizationPlaceholder}
          {...register('organizationName')}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="register-password" className="block text-[14px] font-medium text-brand-text mb-1.5">
              {t.auth.passwordLabel} <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <input
                id="register-password"
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('password')}
                className={`w-full min-h-[42px] pl-3.5 pr-10 py-2 text-[15px] rounded-lg border bg-white text-brand-text focus:outline-none ${
                  errors.password ? 'border-red-500' : 'border-brand-line focus:border-brand-navy'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPass((visible) => !visible)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-navy cursor-pointer"
                aria-label={showPass ? t.auth.hidePassword : t.auth.showPassword}
                aria-pressed={showPass}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.password && <p className="mt-1 text-[13px] text-red-600 font-medium">{errors.password.message}</p>}
            <PasswordStrength value={watchPassword} />
          </div>

          <Input
            label={t.auth.confirmPassword}
            type={showPass ? 'text' : 'password'}
            autoComplete="new-password"
            required
            {...register('confirmPassword')}
            error={errors.confirmPassword?.message}
          />
        </div>

        <label className="flex items-start gap-2.5 text-[13px] text-brand-muted cursor-pointer pt-1">
          <input type="checkbox" {...register('acceptTerms')} className="mt-0.5 rounded border-brand-line accent-brand-navy" />
          <span>
            {t.auth.acceptTerms} (
            <Link to="/terms" className="text-brand-navy font-semibold underline">
              {t.auth.terms}
            </Link>{' '}
            &amp;{' '}
            <Link to="/privacy" className="text-brand-navy font-semibold underline">
              {t.auth.privacy}
            </Link>
            )
          </span>
        </label>
        {errors.acceptTerms && <p className="text-[13px] text-red-600 font-medium">{errors.acceptTerms.message}</p>}

        <Button type="submit" loading={isSubmitting} className="w-full">
          {t.auth.registerBtn}
        </Button>
      </form>

      <SocialLoginButtons />

      <p className="mt-5 text-center text-[13px] text-brand-muted">
        {t.auth.haveAccount}{' '}
        <Link to="/login" className="font-semibold text-brand-navy hover:underline">
          {t.nav.login}
        </Link>
      </p>
    </CulturalAuthShell>
  );
}
