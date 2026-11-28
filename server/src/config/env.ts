import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const configuredJwtSecret = process.env.JWT_SECRET?.trim();
if (!configuredJwtSecret && (process.env.NODE_ENV || 'development') === 'production') {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production.');
}
// A random development secret keeps local sessions isolated per process, but
// production must provide a stable secret so restarts do not sign everyone out.
const runtimeJwtSecret = configuredJwtSecret || crypto.randomBytes(32).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  appUrl: process.env.APP_URL?.trim() || `http://localhost:${process.env.PORT || 3000}`,
  dbDriver: (process.env.DB_DRIVER?.trim().toLowerCase() === 'mariadb' ? 'mariadb' : 'sqlite') as 'sqlite' | 'mariadb',
  dbHost: process.env.DB_HOST?.trim() || '127.0.0.1',
  dbPort: Number(process.env.DB_PORT || 3306),
  dbUser: process.env.DB_USER?.trim() || 'ubutumire_user',
  dbPassword: process.env.DB_PASSWORD || '',
  dbName: process.env.DB_NAME?.trim() || 'ubutumire_plus_db',
  sqlitePath: process.env.SQLITE_PATH?.trim() || path.resolve(process.cwd(), 'server', 'data', 'ubutumire_plus.db'),
  jwtSecret: runtimeJwtSecret,
  jwtExpiresIn: '7d',
  adminBootstrapPasscode: process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim() || '',
  uploadDir: path.resolve(process.cwd(), 'server', 'uploads'),
  maxUploadBytes: 5 * 1024 * 1024,
  maxOrgUploadBytes: 50 * 1024 * 1024,
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET?.trim() || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
  microsoftClientId: process.env.MICROSOFT_CLIENT_ID?.trim() || '',
  microsoftClientSecret: process.env.MICROSOFT_CLIENT_SECRET?.trim() || '',
  oauthEnabled: process.env.OAUTH_ENABLED?.trim().toLowerCase() === 'true',
  resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
  emailFrom: process.env.EMAIL_FROM?.trim() || '',
  // Reminder delivery adapters. Each is optional; an unconfigured adapter
  // fails the job honestly instead of pretending a message was delivered.
  smsProviderUrl: process.env.SMS_PROVIDER_URL?.trim() || '',
  smsProviderToken: process.env.SMS_PROVIDER_TOKEN?.trim() || '',
  whatsappProviderUrl: process.env.WHATSAPP_PROVIDER_URL?.trim() || '',
  whatsappProviderToken: process.env.WHATSAPP_PROVIDER_TOKEN?.trim() || '',
  reminderWorkerEnabled: process.env.REMINDER_WORKER_ENABLED?.trim().toLowerCase() !== 'false',
  reminderWorkerIntervalSeconds: Math.max(15, Number(process.env.REMINDER_WORKER_INTERVAL_SECONDS || 60) || 60),
};

/** Social buttons are exposed only when a provider is explicitly configured. */
export function isOAuthProviderConfigured(provider: 'google' | 'microsoft'): boolean {
  if (!env.oauthEnabled) return false;
  return provider === 'google'
    ? Boolean(env.googleClientId && env.googleClientSecret)
    : Boolean(env.microsoftClientId && env.microsoftClientSecret);
}
