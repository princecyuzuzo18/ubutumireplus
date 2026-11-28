import { env } from '../config/env.ts';
import { execute } from '../database/db.ts';

export type MessageChannel = 'email' | 'sms' | 'whatsapp' | 'in_app';

export interface OutboundMessage {
  recipient: string;
  subject?: string | null;
  body: string;
  language: 'en' | 'rw';
  userId?: number | null;
  organizationId?: number | null;
  notificationType?: string;
  linkUrl?: string | null;
}

export interface DeliveryResult {
  /** "sent" means the provider accepted the message. "delivered" requires
   *  explicit provider confirmation. We never guess "delivered". */
  status: 'sent' | 'delivered' | 'failed';
  provider: string;
  providerReference?: string | null;
  error?: string | null;
}

function failed(provider: string, error: string): DeliveryResult {
  return { status: 'failed', provider, error };
}

/** Generic Resend sender. Only reports "sent" (provider accepted), never "delivered". */
async function sendEmail(message: OutboundMessage): Promise<DeliveryResult> {
  if (!env.resendApiKey || !env.emailFrom) {
    return failed('resend', 'Email provider is not configured (RESEND_API_KEY / EMAIL_FROM).');
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [message.recipient],
        subject: message.subject || 'Ubutumire Plus',
        text: message.body,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const raw = await response.text();
    let parsed: any = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      // A non-JSON response is still usable for status code handling.
    }
    if (!response.ok) {
      return failed('resend', parsed?.message || `Resend returned HTTP ${response.status}.`);
    }
    return { status: 'sent', provider: 'resend', providerReference: parsed?.id ? String(parsed.id) : null };
  } catch (error) {
    return failed('resend', (error as Error).message || 'Email provider request failed.');
  }
}

/** Sends through a configurable HTTP adapter for SMS or WhatsApp. */
async function sendGateway(
  channel: 'sms' | 'whatsapp',
  message: OutboundMessage,
): Promise<DeliveryResult> {
  const url = channel === 'sms' ? env.smsProviderUrl : env.whatsappProviderUrl;
  const token = channel === 'sms' ? env.smsProviderToken : env.whatsappProviderToken;
  const provider = channel === 'sms' ? 'sms-gateway' : 'whatsapp-gateway';
  if (!url) {
    return failed(provider, `${channel.toUpperCase()} provider is not configured (${channel.toUpperCase()}_PROVIDER_URL).`);
  }
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        channel,
        to: message.recipient,
        subject: message.subject || undefined,
        message: message.body,
        language: message.language,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const raw = await response.text();
    let parsed: any = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      // handled below
    }
    if (!response.ok) {
      return failed(provider, parsed?.error || `Provider returned HTTP ${response.status}.`);
    }
    const reported = String(parsed?.status || '').toLowerCase();
    const status = reported === 'delivered' ? 'delivered' : 'sent';
    return {
      status,
      provider,
      providerReference: parsed?.reference || parsed?.id ? String(parsed.reference || parsed.id) : null,
    };
  } catch (error) {
    return failed(provider, (error as Error).message || `${channel} provider request failed.`);
  }
}

/** In-app delivery writes a real notification row; it never invents an external send. */
async function sendInApp(message: OutboundMessage): Promise<DeliveryResult> {
  if (!message.userId) {
    return failed('in_app', 'In-app reminders require an organizer user.');
  }
  try {
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await execute(
      `INSERT INTO notifications (user_id, organization_id, type, title, message, link_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        message.userId,
        message.organizationId || null,
        message.notificationType || 'system',
        message.subject || 'Ubutumire Plus',
        message.body,
        message.linkUrl || null,
        now,
        now,
      ],
    );
    return { status: 'delivered', provider: 'in_app' };
  } catch (error) {
    return failed('in_app', (error as Error).message || 'Could not create in-app notification.');
  }
}

/**
 * Sends one reminder through the requested adapter. Provider configuration is
 * entirely environment-driven, so adding a provider never requires code changes.
 */
export async function deliverMessage(channel: MessageChannel, message: OutboundMessage): Promise<DeliveryResult> {
  switch (channel) {
    case 'email':
      return sendEmail(message);
    case 'sms':
      return sendGateway('sms', message);
    case 'whatsapp':
      return sendGateway('whatsapp', message);
    case 'in_app':
      return sendInApp(message);
    default:
      return failed('unknown', `Unsupported channel: ${channel}`);
  }
}

export function isChannelConfigured(channel: MessageChannel): boolean {
  switch (channel) {
    case 'email':
      return Boolean(env.resendApiKey && env.emailFrom);
    case 'sms':
      return Boolean(env.smsProviderUrl);
    case 'whatsapp':
      return Boolean(env.whatsappProviderUrl);
    case 'in_app':
      return true;
    default:
      return false;
  }
}
