import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { query, queryOne } from '../database/db.ts';

export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  preferredLanguage: string;
  status: string;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
  organizationId: number | null;
  organizationName: string | null;
  organizationRole: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export interface JwtPayload {
  sub: number;
  email: string;
  purpose?: 'session' | '2fa_challenge';
  provider?: 'google' | 'microsoft';
}

export function signAuthToken(userId: number, email: string): string {
  return jwt.sign({ sub: userId, email, purpose: 'session' }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

/** Short-lived token that proves password verification while a 2FA code is pending. */
export function signTwoFactorChallenge(userId: number, email: string): string {
  return jwt.sign({ sub: userId, email, purpose: '2fa_challenge' }, env.jwtSecret, {
    expiresIn: '5m',
  });
}

export function verifyTwoFactorChallenge(token: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as unknown as JwtPayload;
    return decoded.purpose === '2fa_challenge' && decoded.sub ? decoded : null;
  } catch {
    return null;
  }
}

/** CSRF state for the OAuth authorization-code flow. */
export function signOAuthState(provider: 'google' | 'microsoft'): string {
  return jwt.sign({ provider, nonce: crypto.randomBytes(12).toString('hex') }, env.jwtSecret, {
    expiresIn: '10m',
  });
}

export function verifyOAuthState(state: string, provider: 'google' | 'microsoft'): boolean {
  try {
    const decoded = jwt.verify(state, env.jwtSecret) as unknown as JwtPayload;
    return decoded.provider === provider;
  } catch {
    return false;
  }
}

export async function loadAuthUser(userId: number): Promise<AuthUser | null> {
  const user = await queryOne<{
    id: number;
    first_name: string;
    last_name: string;
    email: string;
    phone: string | null;
    country: string;
    preferred_language: string;
    status: string;
    must_change_password: number;
  }>(
    `SELECT id, first_name, last_name, email, phone, country, preferred_language, status, must_change_password
     FROM users WHERE id = ?`,
    [userId],
  );

  if (!user || user.status !== 'active') return null;

  const roleRows = await query<{ name: string }>(
    `SELECT r.name FROM roles r
     INNER JOIN user_roles ur ON ur.role_id = r.id
     WHERE ur.user_id = ?`,
    [user.id],
  );
  const roles = roleRows.map((r) => r.name);

  const permRows = await query<{ name: string }>(
    `SELECT DISTINCT p.name FROM permissions p
     INNER JOIN role_permissions rp ON rp.permission_id = p.id
     INNER JOIN user_roles ur ON ur.role_id = rp.role_id
     WHERE ur.user_id = ?`,
    [user.id],
  );
  const permissions = permRows.map((p) => p.name);

  const orgRow = await queryOne<{
    organization_id: number;
    org_name: string;
    role_name: string;
  }>(
    `SELECT om.organization_id, o.name AS org_name, om.role_name
     FROM organization_members om
     INNER JOIN organizations o ON o.id = om.organization_id
     WHERE om.user_id = ? AND om.status = 'active'
     ORDER BY om.id ASC LIMIT 1`,
    [user.id],
  );

  return {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    phone: user.phone,
    country: user.country,
    preferredLanguage: user.preferred_language,
    status: user.status,
    mustChangePassword: Boolean(user.must_change_password),
    roles,
    permissions,
    organizationId: orgRow ? orgRow.organization_id : null,
    organizationName: orgRow ? orgRow.org_name : null,
    organizationRole: orgRow ? orgRow.role_name : null,
  };
}

export async function optionalAuthMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token: string | null = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.ubutumire_session) {
      token = String(req.cookies.ubutumire_session);
    }

    if (!token) {
      return next();
    }

    const decoded = jwt.verify(token, env.jwtSecret) as unknown as JwtPayload;
    // 2FA challenge tokens also contain a user ID. Without this check they
    // could be replayed as a full session before the second factor is entered.
    if (decoded && decoded.sub && decoded.purpose === 'session') {
      const authUser = await loadAuthUser(Number(decoded.sub));
      if (authUser) {
        req.authUser = authUser;
      }
    }
  } catch {
    // Invalid or expired token: proceed unauthenticated
  }
  next();
}
