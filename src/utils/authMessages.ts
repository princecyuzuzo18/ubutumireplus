import type { TranslationDict } from '../locales/en';

type ServerErrorCopy = TranslationDict['auth']['serverErrors'];

/** Map known backend auth errors to the active language; keep unknown errors verbatim. */
export function localizeAuthError(error: unknown, copy: ServerErrorCopy, fallback: string): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const normalized = message.toLowerCase();

  if (normalized.includes('invalid credentials')) return copy.invalidCredentials;
  if (normalized.includes('suspended')) return copy.suspended;
  if (normalized.includes('inactive')) return copy.inactive;
  if (normalized.includes('email address already exists')) return copy.emailExists;
  if (normalized.includes('phone number already exists')) return copy.phoneExists;
  if (normalized.includes('verification session')) return copy.expiredChallenge;
  if (normalized.includes('invalid verification code')) return copy.invalidCode;
  if (normalized.includes('reset token') || normalized.includes('invalid token')) return copy.invalidToken;
  if (normalized.includes('could not be delivered')) return copy.emailDeliveryFailed;

  return message || fallback;
}
