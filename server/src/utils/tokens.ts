import crypto from 'node:crypto';

export function generatePublicToken(prefix = 'ub'): string {
  return `${prefix}_${crypto.randomBytes(18).toString('base64url')}`;
}

export function generateQrToken(): string {
  return `qr_${crypto.randomBytes(20).toString('base64url')}`;
}

export function generateReferenceCode(prefix = 'GST'): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}
