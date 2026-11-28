import crypto from 'node:crypto';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

/** Tighter, per-account limiter for password checks; successful sign-ins do not consume quota. */
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip || '')}:${String(req.body?.identifier || '').trim().toLowerCase()}`,
  message: { error: 'Too many sign-in attempts for this account. Please try again shortly.' },
});

/**
 * Tighter limiter for TOTP checks and password recovery. The identifier is
 * hashed so raw tokens/emails are never used as in-memory map keys.
 */
export const sensitiveAuthRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const raw = String(
      req.body?.email || req.body?.identifier || req.body?.token || req.body?.challengeToken || '',
    )
      .trim()
      .toLowerCase();
    const fingerprint = raw
      ? crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24)
      : 'anonymous';
    return `${ipKeyGenerator(req.ip || '')}:${fingerprint}`;
  },
  message: { error: 'Too many verification attempts. Please try again shortly.' },
});

export const publicRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});
