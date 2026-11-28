import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { env, isOAuthProviderConfigured } from '../config/env.ts';
import { execute, nowSql, queryOne } from '../database/db.ts';
import {
  loadAuthUser,
  signAuthToken,
  signOAuthState,
  signTwoFactorChallenge,
  verifyOAuthState,
  verifyTwoFactorChallenge,
} from '../middleware/auth.ts';
import { authRateLimiter, loginRateLimiter, sensitiveAuthRateLimiter } from '../middleware/rateLimit.ts';
import { requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { isEmailDeliveryConfigured, sendPasswordResetEmail } from '../utils/email.ts';
import { buildOtpauthUri, generateTotpSecret, verifyTotp } from '../utils/totp.ts';
import { hashToken, slugify } from '../utils/tokens.ts';

const router = Router();

// Authentication responses must never be cached by proxies or browsers.
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().min(8).max(30),
  country: z.string().trim().min(2).max(80).default('Rwanda'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
  preferredLanguage: z.enum(['en', 'rw', 'fr']).default('en'),
  organizationName: z.string().trim().min(2).max(150).optional(),
  acceptTerms: z.literal(true, { message: 'You must accept the Terms and Conditions' }),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});

const adminSetupSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(190),
  password: z
    .string()
    .min(8)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
});

function sessionCookieOptions(rememberMe: boolean) {
  const maxAge = rememberMe ? 7 * 24 * 60 * 60 * 1000 : undefined;
  const production = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? ('none' as const) : ('lax' as const),
    ...(production ? { partitioned: true } : {}),
    ...(maxAge ? { maxAge } : {}),
  };
}

function setSessionCookie(res: any, token: string, rememberMe: boolean) {
  res.cookie('ubutumire_session', token, sessionCookieOptions(rememberMe));
}

/** Provision a real organizer account for a verified social profile. */
async function findOrCreateOAuthUser(input: {
  email: string;
  firstName: string;
  lastName: string;
}): Promise<{ id: number; status: string } | null> {
  const existing = await queryOne<{ id: number; status: string }>(
    'SELECT id, status FROM users WHERE LOWER(email) = ?',
    [input.email],
  );
  if (existing) return existing;

  const organizerRole = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', ['organizer']);
  const freePlan = await queryOne<{ id: number }>('SELECT id FROM subscription_plans WHERE code = ?', ['FREE']);
  if (!organizerRole || !freePlan) return null;

  // Social accounts have no local password; a random hash prevents password login.
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  const inserted = await execute(
    `INSERT INTO users (first_name, last_name, email, country, preferred_language, password_hash, status, email_verified)
     VALUES (?, ?, ?, 'Rwanda', 'en', ?, 'active', 1)`,
    [input.firstName, input.lastName, input.email, passwordHash],
  );
  const userId = inserted.insertId;

  await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [userId, organizerRole.id]);
  const orgName = `${input.firstName} ${input.lastName} Events`;
  const orgSlug = `${slugify(orgName)}-${userId}`;
  const orgRes = await execute(
    `INSERT INTO organizations (owner_user_id, name, slug, country, currency, email)
     VALUES (?, ?, ?, 'Rwanda', 'RWF', ?)`,
    [userId, orgName, orgSlug, input.email],
  );
  await execute(
    `INSERT INTO organization_members (organization_id, user_id, role_name, status)
     VALUES (?, ?, 'organizer', 'active')`,
    [orgRes.insertId, userId],
  );
  await execute(
    'INSERT INTO subscriptions (organization_id, plan_id, status, starts_at) VALUES (?, ?, \'active\', ?)',
    [orgRes.insertId, freePlan.id, nowSql()],
  );

  return { id: userId, status: 'active' };
}

function oauthStartHandler(provider: 'google' | 'microsoft') {
  return (_req: Request, res: Response): void => {
    if (!isOAuthProviderConfigured(provider)) {
      res.status(404).json({ error: 'This sign-in provider is not configured.' });
      return;
    }

    const isGoogle = provider === 'google';
    const url = new URL(
      isGoogle
        ? 'https://accounts.google.com/o/oauth2/v2/auth'
        : 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    );
    url.searchParams.set('client_id', isGoogle ? env.googleClientId : env.microsoftClientId);
    url.searchParams.set('redirect_uri', `${env.appUrl}/api/auth/${provider}/callback`);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', isGoogle ? 'openid email profile' : 'openid profile email User.Read');
    url.searchParams.set('state', signOAuthState(provider));
    url.searchParams.set('prompt', 'select_account');
    if (isGoogle) url.searchParams.set('access_type', 'online');
    res.redirect(url.toString());
  };
}

function oauthCallbackHandler(provider: 'google' | 'microsoft') {
  return async (req: Request, res: Response): Promise<void> => {
    const fail = () => res.redirect(`${env.appUrl}/login?error=oauth_failed`);
    try {
      if (!isOAuthProviderConfigured(provider)) {
        fail();
        return;
      }
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !verifyOAuthState(state, provider)) {
        fail();
        return;
      }

      const isGoogle = provider === 'google';
      const tokenResponse = await fetch(
        isGoogle ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: isGoogle ? env.googleClientId : env.microsoftClientId,
            client_secret: isGoogle ? env.googleClientSecret : env.microsoftClientSecret,
            code,
            grant_type: 'authorization_code',
            redirect_uri: `${env.appUrl}/api/auth/${provider}/callback`,
          }).toString(),
        },
      );
      if (!tokenResponse.ok) {
        fail();
        return;
      }
      const tokenData = (await tokenResponse.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        fail();
        return;
      }

      const profileResponse = await fetch(
        isGoogle
          ? 'https://www.googleapis.com/oauth2/v3/userinfo'
          : 'https://graph.microsoft.com/oidc/userinfo',
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
      );
      if (!profileResponse.ok) {
        fail();
        return;
      }
      const profile = (await profileResponse.json()) as {
        email?: string;
        preferred_username?: string;
        given_name?: string;
        family_name?: string;
      };
      const email = String(profile.email || profile.preferred_username || '').toLowerCase();
      if (!email) {
        fail();
        return;
      }

      const account = await findOrCreateOAuthUser({
        email,
        firstName: String(profile.given_name || email.split('@')[0]).slice(0, 80),
        lastName: String(profile.family_name || 'User').slice(0, 80),
      });
      const user = account ? await loadAuthUser(account.id) : null;
      if (!account || account.status !== 'active' || !user) {
        fail();
        return;
      }

      const token = signAuthToken(user.id, user.email);
      setSessionCookie(res, token, false);
      await logActivity({
        userId: user.id,
        organizationId: user.organizationId,
        action: 'auth.oauth_login',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });
      res.redirect(`${env.appUrl}${user.roles.includes('super_admin') ? '/admin' : '/dashboard'}?auth=success`);
    } catch {
      fail();
    }
  };
}

async function hasSuperAdmin(): Promise<boolean> {
  const row = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM user_roles ur
     INNER JOIN roles r ON r.id = ur.role_id
     WHERE r.name = 'super_admin'`,
  );
  return Number(row?.cnt || 0) > 0;
}

router.get('/admin-setup-status', async (_req, res) => {
  const exists = await hasSuperAdmin();
  res.json({
    needsAdminSetup: !exists && !env.adminBootstrapPasscode,
  });
});

router.post('/admin-setup', authRateLimiter, async (req, res) => {
  const parsed = adminSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    return;
  }

  if (env.adminBootstrapPasscode) {
    res.status(403).json({ error: 'Administrator is managed via environment configuration.' });
    return;
  }

  const alreadyClaimed = await hasSuperAdmin();
  if (alreadyClaimed) {
    res.status(403).json({ error: 'Super Admin account has already been initialized.' });
    return;
  }

  const { firstName, lastName, email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const existingEmail = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const adminRole = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', ['super_admin']);
  if (!adminRole) {
    res.status(500).json({ error: 'Super Admin role not initialized.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const inserted = await execute(
    `INSERT INTO users (first_name, last_name, email, country, preferred_language, password_hash, status, email_verified, must_change_password)
     VALUES (?, ?, ?, 'Rwanda', 'en', ?, 'active', 1, 0)`,
    [firstName, lastName, normalizedEmail, passwordHash],
  );

  await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [inserted.insertId, adminRole.id]);

  await logActivity({
    userId: inserted.insertId,
    action: 'admin.bootstrap_claimed',
    entityType: 'user',
    entityId: inserted.insertId,
    ipAddress: req.ip,
  });

  const token = signAuthToken(inserted.insertId, normalizedEmail);
  setSessionCookie(res, token, false);
  const user = await loadAuthUser(inserted.insertId);
  res.status(201).json({ token, user });
});

router.get('/providers', (_req, res) => {
  res.json({
    google: isOAuthProviderConfigured('google'),
    microsoft: isOAuthProviderConfigured('microsoft'),
  });
});

router.get('/google/start', oauthStartHandler('google'));
router.get('/google/callback', authRateLimiter, oauthCallbackHandler('google'));
router.get('/microsoft/start', oauthStartHandler('microsoft'));
router.get('/microsoft/callback', authRateLimiter, oauthCallbackHandler('microsoft'));

router.get('/2fa/status', requireAuth, async (req, res) => {
  const row = await queryOne<{ secret: string; enabled: number }>(
    'SELECT secret, enabled FROM user_two_factor WHERE user_id = ?',
    [req.authUser!.id],
  );
  res.json({ enabled: Boolean(row?.enabled), configured: Boolean(row?.secret) });
});

router.post('/2fa/setup', authRateLimiter, requireAuth, async (req, res) => {
  const secret = generateTotpSecret();
  const upsert =
    env.dbDriver === 'mariadb'
      ? `INSERT INTO user_two_factor (user_id, secret, enabled)
         VALUES (?, ?, 0)
         ON DUPLICATE KEY UPDATE secret = VALUES(secret), enabled = 0, confirmed_at = NULL`
      : `INSERT INTO user_two_factor (user_id, secret, enabled)
         VALUES (?, ?, 0)
         ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, enabled = 0, confirmed_at = NULL`;
  await execute(upsert, [req.authUser!.id, secret]);
  res.json({
    secret,
    otpauthUrl: buildOtpauthUri(req.authUser!.email, secret),
  });
});

router.post('/2fa/enable', sensitiveAuthRateLimiter, requireAuth, async (req, res) => {
  const parsed = z.object({ code: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.' });
    return;
  }
  const row = await queryOne<{ secret: string }>(
    'SELECT secret FROM user_two_factor WHERE user_id = ? AND enabled = 0',
    [req.authUser!.id],
  );
  if (!row || !verifyTotp(parsed.data.code, row.secret)) {
    res.status(400).json({ error: 'That verification code is invalid or has expired.' });
    return;
  }
  await execute(
    'UPDATE user_two_factor SET enabled = 1, confirmed_at = ? WHERE user_id = ?',
    [nowSql(), req.authUser!.id],
  );
  await logActivity({
    userId: req.authUser!.id,
    action: 'auth.2fa_enabled',
    entityType: 'user',
    entityId: req.authUser!.id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.post('/2fa/disable', authRateLimiter, requireAuth, async (req, res) => {
  const parsed = z
    .object({ code: z.string().regex(/^\d{6}$/).optional(), password: z.string().min(1).optional() })
    .safeParse(req.body);
  if (!parsed.success || (!parsed.data.code && !parsed.data.password)) {
    res.status(400).json({ error: 'Provide a verification code or your password to disable two-step verification.' });
    return;
  }

  const row = await queryOne<{ secret: string; enabled: number }>(
    'SELECT secret, enabled FROM user_two_factor WHERE user_id = ? AND enabled = 1',
    [req.authUser!.id],
  );
  if (!row) {
    res.status(400).json({ error: 'Two-step verification is not enabled.' });
    return;
  }

  let verified = false;
  if (parsed.data.code) {
    verified = verifyTotp(parsed.data.code, row.secret);
  } else if (parsed.data.password) {
    const userRow = await queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.authUser!.id],
    );
    verified = Boolean(userRow && (await bcrypt.compare(parsed.data.password, userRow.password_hash)));
  }
  if (!verified) {
    res.status(400).json({ error: 'Verification failed.' });
    return;
  }

  await execute('DELETE FROM user_two_factor WHERE user_id = ?', [req.authUser!.id]);
  await logActivity({
    userId: req.authUser!.id,
    action: 'auth.2fa_disabled',
    entityType: 'user',
    entityId: req.authUser!.id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.post('/2fa/verify', sensitiveAuthRateLimiter, async (req, res) => {
  const parsed = z
    .object({ challengeToken: z.string().min(10), code: z.string().regex(/^\d{6}$/) })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.' });
    return;
  }
  const challenge = verifyTwoFactorChallenge(parsed.data.challengeToken);
  if (!challenge) {
    res.status(400).json({ error: 'The verification session has expired. Please sign in again.' });
    return;
  }
  const row = await queryOne<{ secret: string; enabled: number }>(
    'SELECT secret, enabled FROM user_two_factor WHERE user_id = ? AND enabled = 1',
    [challenge.sub],
  );
  if (!row || !verifyTotp(parsed.data.code, row.secret)) {
    res.status(401).json({ error: 'Invalid verification code.' });
    return;
  }
  const user = await loadAuthUser(challenge.sub);
  if (!user) {
    res.status(403).json({ error: 'Account is inactive.' });
    return;
  }

  await execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowSql(), user.id]);
  await logActivity({
    userId: user.id,
    organizationId: user.organizationId,
    action: 'auth.login',
    entityType: 'user',
    entityId: user.id,
    ipAddress: req.ip,
  });
  const token = signAuthToken(user.id, user.email);
  setSessionCookie(res, token, false);
  res.json({ token, user });
});

router.post('/register', authRateLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const data = parsed.data;
  const email = data.email.toLowerCase();

  const dupEmail = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
  if (dupEmail) {
    res.status(409).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const dupPhone = await queryOne<{ id: number }>('SELECT id FROM users WHERE phone = ?', [data.phone]);
  if (dupPhone) {
    res.status(409).json({ error: 'An account with this phone number already exists.' });
    return;
  }

  const organizerRole = await queryOne<{ id: number }>('SELECT id FROM roles WHERE name = ?', ['organizer']);
  const freePlan = await queryOne<{ id: number }>('SELECT id FROM subscription_plans WHERE code = ?', ['FREE']);
  if (!organizerRole || !freePlan) {
    res.status(500).json({ error: 'Platform roles or subscription plans are not seeded.' });
    return;
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const userRes = await execute(
    `INSERT INTO users (first_name, last_name, email, phone, country, preferred_language, password_hash, status, email_verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0)`,
    [data.firstName, data.lastName, email, data.phone, data.country, data.preferredLanguage, passwordHash],
  );
  const userId = userRes.insertId;

  await execute('INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)', [userId, organizerRole.id]);

  const orgName = data.organizationName || `${data.firstName} ${data.lastName} Events`;
  const orgSlug = `${slugify(orgName)}-${userId}`;
  const orgRes = await execute(
    `INSERT INTO organizations (owner_user_id, name, slug, country, currency, phone, email)
     VALUES (?, ?, ?, ?, 'RWF', ?, ?)`,
    [userId, orgName, orgSlug, data.country, data.phone, email],
  );
  const organizationId = orgRes.insertId;

  await execute(
    `INSERT INTO organization_members (organization_id, user_id, role_name, status)
     VALUES (?, ?, 'organizer', 'active')`,
    [organizationId, userId],
  );

  await execute(
    `INSERT INTO subscriptions (organization_id, plan_id, status, starts_at)
     VALUES (?, ?, 'active', ?)`,
    [organizationId, freePlan.id, nowSql()],
  );

  await logActivity({
    userId,
    organizationId,
    action: 'auth.register',
    entityType: 'user',
    entityId: userId,
    ipAddress: req.ip,
  });

  const token = signAuthToken(userId, email);
  setSessionCookie(res, token, false);
  const user = await loadAuthUser(userId);
  res.status(201).json({ token, user });
});

router.post('/login', loginRateLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide your email or phone and password.' });
    return;
  }

  const { identifier, password, rememberMe } = parsed.data;
  const normalized = identifier.trim().toLowerCase();

  const userRow = await queryOne<{
    id: number;
    email: string;
    password_hash: string;
    status: string;
  }>('SELECT id, email, password_hash, status FROM users WHERE LOWER(email) = ? OR phone = ? LIMIT 1', [
    normalized,
    identifier.trim(),
  ]);

  if (!userRow) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  const valid = await bcrypt.compare(password, userRow.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  if (userRow.status === 'suspended') {
    res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    return;
  }

  const twoFactor = await queryOne<{ secret: string; enabled: number }>(
    'SELECT secret, enabled FROM user_two_factor WHERE user_id = ? AND enabled = 1',
    [userRow.id],
  );
  if (twoFactor?.enabled) {
    await execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowSql(), userRow.id]);
    await logActivity({
      userId: userRow.id,
      action: 'auth.2fa_challenge',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });
    res.json({ twoFactorRequired: true, challengeToken: signTwoFactorChallenge(userRow.id, userRow.email) });
    return;
  }

  await execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowSql(), userRow.id]);

  const user = await loadAuthUser(userRow.id);
  if (!user) {
    res.status(403).json({ error: 'Account is inactive.' });
    return;
  }

  const token = signAuthToken(user.id, user.email);
  setSessionCookie(res, token, Boolean(rememberMe));

  await logActivity({
    userId: user.id,
    organizationId: user.organizationId,
    action: 'auth.login',
    entityType: 'user',
    entityId: user.id,
    ipAddress: req.ip,
  });

  res.json({ token, user });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('ubutumire_session', sessionCookieOptions(false));
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(8)
      .regex(/[A-Z]/, 'Include an uppercase letter')
      .regex(/[0-9]/, 'Include a number'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input' });
    return;
  }

  const row = await queryOne<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', [
    req.authUser!.id,
  ]);
  if (!row || !(await bcrypt.compare(parsed.data.currentPassword, row.password_hash))) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await execute('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?', [
    newHash,
    nowSql(),
    req.authUser!.id,
  ]);

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'auth.password_changed',
    entityType: 'user',
    entityId: req.authUser!.id,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

router.post('/forgot-password', sensitiveAuthRateLimiter, async (req, res) => {
  const schema = z.object({ email: z.string().trim().email() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  const user = await queryOne<{ id: number }>('SELECT id FROM users WHERE LOWER(email) = ?', [
    parsed.data.email.toLowerCase(),
  ]);

  const deliveryConfigured = isEmailDeliveryConfigured();
  if (user && deliveryConfigured) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    await execute('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [
      user.id,
      tokenHash,
      expiresAt,
    ]);
    try {
      await sendPasswordResetEmail(parsed.data.email.toLowerCase(), rawToken);
      await logActivity({
        userId: user.id,
        action: 'auth.password_reset_requested',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });
    } catch (error) {
      console.error('Password reset email delivery failed:', error);
      res.status(502).json({ error: 'Recovery email could not be delivered. Please try again later.' });
      return;
    }
  }

  // The response is identical whether or not the account exists: no account enumeration.
  res.json({
    ok: true,
    emailDeliveryConfigured: deliveryConfigured,
    message: deliveryConfigured
      ? 'If an account matches this email, password reset instructions have been sent.'
      : 'Recovery is not available for this deployment yet. Ask your administrator to configure password-reset email delivery.',
  });
});

router.post('/reset-password', sensitiveAuthRateLimiter, async (req, res) => {
  const schema = z.object({
    token: z.string().min(10),
    newPassword: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid token or password format.' });
    return;
  }

  const tokenHash = hashToken(parsed.data.token);
  const record = await queryOne<{ id: number; user_id: number; expires_at: string; used_at: string | null }>(
    'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?',
    [tokenHash],
  );

  if (!record || record.used_at || new Date(record.expires_at.replace(' ', 'T') + 'Z') < new Date()) {
    res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await execute('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?', [
    passwordHash,
    nowSql(),
    record.user_id,
  ]);
  await execute('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?', [nowSql(), record.id]);

  res.json({ ok: true });
});

export default router;
