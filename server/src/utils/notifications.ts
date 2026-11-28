import { env } from '../config/env.ts';
import { execute, query } from '../database/db.ts';
import { createNotification } from './audit.ts';

export const NOTIFICATION_TYPES = [
  'rsvp',
  'rsvp_update',
  'event_upcoming',
  'event_changed',
  'task_deadline',
  'task_assignment',
  'team_assignment',
  'ticket_registered',
  'ticket_checked_in',
  'checkin_result',
  'gallery_photo',
  'gift_reserved',
  'contribution',
  'system',
] as const;

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  rsvp: 'New RSVP',
  rsvp_update: 'RSVP update',
  event_upcoming: 'Upcoming event',
  event_changed: 'Event change',
  task_deadline: 'Task deadline',
  task_assignment: 'Task assignment',
  team_assignment: 'Team assignment',
  ticket_registered: 'Ticket registration',
  ticket_checked_in: 'Ticket checked in',
  checkin_result: 'Check-in result',
  gallery_photo: 'Gallery upload',
  gift_reserved: 'Gift reserved',
  contribution: 'Contribution update',
  system: 'System',
};

export const DEFAULT_NOTIFICATION_PREFERENCES = Object.fromEntries(
  NOTIFICATION_TYPES.map((type) => [type, true]),
);

/** External email is opt-in: nothing is sent unless a provider is configured. */
export function isExternalNotificationConfigured(): boolean {
  return Boolean(env.resendApiKey && env.emailFrom);
}

export interface NotificationInput {
  userId: number;
  organizationId?: number | null;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
}

/** Writes the in-app notification first; external delivery is prepared only when configured. */
export async function deliverNotification(input: NotificationInput): Promise<number | null> {
  let typeEnabled = true;
  let emailEnabled = false;
  let inAppEnabled = true;
  try {
    const { queryOne } = await import('../database/db.ts');
    const prefs = await queryOne<any>(
      'SELECT in_app_enabled, email_enabled, types_json FROM notification_preferences WHERE user_id = ?',
      [input.userId],
    );
    if (prefs) {
      inAppEnabled = Boolean(prefs.in_app_enabled);
      emailEnabled = Boolean(prefs.email_enabled);
      try {
        const types = prefs.types_json ? JSON.parse(prefs.types_json) : {};
        if (typeof types[input.type] === 'boolean') typeEnabled = types[input.type];
      } catch {
        typeEnabled = true;
      }
    }
  } catch {
    // Preferences table may not exist on an older database; defaults apply.
  }
  if (!typeEnabled) return null;

  const notificationId = inAppEnabled ? await createNotification(input) : null;

  if (emailEnabled && isExternalNotificationConfigured() && notificationId) {
    await execute(
      `INSERT INTO notification_outbox (notification_id, user_id, channel, provider, status, payload_json)
       VALUES (?, ?, 'email', 'resend', 'queued', ?)`,
      [notificationId, input.userId, JSON.stringify({ title: input.title, message: input.message })],
    ).catch(() => undefined);
  }
  return notificationId;
}

async function queryOneSafe<T>(sql: string, params: any[]): Promise<T | undefined> {
  try {
    const { queryOne } = await import('../database/db.ts');
    return (await queryOne<T>(sql, params)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Notifies the event owner and all active per-event team members. */
export async function notifyEventStakeholders(params: {
  eventId: number;
  organizationId?: number | null;
  type: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  excludeUserId?: number;
}): Promise<number> {
  const recipients = new Set<number>();
  const event = await queryOneSafe<{ created_by: number; organization_id: number }>(
    'SELECT created_by, organization_id FROM events WHERE id = ?',
    [params.eventId],
  );
  if (event) {
    recipients.add(Number(event.created_by));
    params.organizationId = params.organizationId ?? event.organization_id;
  }
  const team = await query<{ user_id: number }>(
    "SELECT user_id FROM event_team_members WHERE event_id = ? AND status = 'active' AND user_id IS NOT NULL",
    [params.eventId],
  ).catch(() => [] as { user_id: number }[]);
  team.forEach((member) => recipients.add(Number(member.user_id)));
  if (params.excludeUserId) recipients.delete(params.excludeUserId);

  let delivered = 0;
  for (const userId of recipients) {
    const result = await deliverNotification({
      userId,
      organizationId: params.organizationId,
      type: params.type,
      title: params.title,
      message: params.message,
      linkUrl: params.linkUrl,
    });
    if (result) delivered += 1;
  }
  return delivered;
}
