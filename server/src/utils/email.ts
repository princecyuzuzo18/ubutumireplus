import { env } from '../config/env.ts';

/** Password-reset delivery uses a real transactional email API when configured. */
export function isEmailDeliveryConfigured(): boolean {
  return Boolean(env.resendApiKey && env.emailFrom);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetEmail(to: string, rawToken: string): Promise<void> {
  if (!isEmailDeliveryConfigured()) {
    throw new Error('Email delivery is not configured');
  }

  const resetUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const safeTo = escapeHtml(to);
  const safeUrl = escapeHtml(resetUrl);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.emailFrom,
      to: [to],
      subject: 'UBUTUMIRE PLUS — Reset your password',
      html: `<div style="font-family:Arial,sans-serif;color:#1F2937">
        <h2 style="color:#172554">Reset your password</h2>
        <p>Hello ${safeTo},</p>
        <p>We received a request to reset your UBUTUMIRE PLUS password. This link expires in one hour.</p>
        <p><a href="${safeUrl}" style="color:#172554;font-weight:bold">Reset my password</a></p>
        <p style="color:#6B7280;font-size:12px">If you did not request this, you can ignore this message.</p>
      </div>`,
      text: `Reset your UBUTUMIRE PLUS password within one hour: ${resetUrl}`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Email delivery failed with status ${response.status}`);
  }
}
