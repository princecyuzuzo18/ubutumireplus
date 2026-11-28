import crypto from 'node:crypto';
import { env } from '../config/env.ts';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { deliverMessage, type DeliveryResult, type MessageChannel } from './messageProviders.ts';

export type ReminderAudience = 'guest' | 'organizer';

export interface ReminderTypeDefinition {
  code: string;
  audience: ReminderAudience;
  channel: MessageChannel;
  offsetDays: number;
  sendTime: string;
  label: { en: string; rw: string };
  subject: { en: string; rw: string };
  body: { en: string; rw: string };
}

/** Default bilingual schedules. Organizers can enable, disable and edit each one. */
export const REMINDER_TYPES: ReminderTypeDefinition[] = [
  {
    code: 'guest_immediate',
    audience: 'guest',
    channel: 'email',
    offsetDays: 0,
    sendTime: '09:00',
    label: { en: 'When invitation is delivered', rw: 'Igihe ubutumire butangwa' },
    subject: { en: 'You are invited: {{title}}', rw: 'Ubutumire: {{title}}' },
    body: {
      en: 'Dear {{guest}}, you are warmly invited to {{title}} on {{date}} at {{time}}, {{venue}}. Please RSVP by {{deadline}}: {{link}}',
      rw: 'Mwene {{guest}}, muratumirwa kuri {{title}} ku wa {{date}} saa {{time}}, ahari {{venue}}. Mwitabire mbere ya {{deadline}} hano: {{link}}',
    },
  },
  {
    code: 'guest_t_minus_7',
    audience: 'guest',
    channel: 'email',
    offsetDays: -7,
    sendTime: '09:00',
    label: { en: '7 days before', rw: 'Iminsi 7 mbere' },
    subject: { en: 'Reminder: {{title}} in 7 days', rw: 'Kwibutsa: {{title}} muri iminsi 7' },
    body: {
      en: 'Hello {{guest}}, a gentle reminder that {{title}} is on {{date}} at {{time}}, {{venue}}. We hope to see you there.',
      rw: 'Muraho {{guest}}, kwibutsa ko {{title}} izaba ku wa {{date}} saa {{time}}, ahari {{venue}}. Turanyotewe no kubabona.',
    },
  },
  {
    code: 'guest_t_minus_3',
    audience: 'guest',
    channel: 'email',
    offsetDays: -3,
    sendTime: '09:00',
    label: { en: '3 days before', rw: 'Iminsi 3 mbere' },
    subject: { en: 'Reminder: {{title}} in 3 days', rw: 'Kwibutsa: {{title}} muri iminsi 3' },
    body: {
      en: 'Hello {{guest}}, {{title}} is in 3 days ({{date}}, {{time}}) at {{venue}}. Please confirm your attendance by {{deadline}}.',
      rw: 'Muraho {{guest}}, {{title}} izaba muri iminsi 3 ({{date}}, {{time}}) ahari {{venue}}. Mwemeza kubitabira mbere ya {{deadline}}.',
    },
  },
  {
    code: 'guest_t_minus_1',
    audience: 'guest',
    channel: 'email',
    offsetDays: -1,
    sendTime: '09:00',
    label: { en: '1 day before', rw: 'Umunsi 1 mbere' },
    subject: { en: 'Tomorrow: {{title}}', rw: 'Ejo: {{title}}' },
    body: {
      en: 'Hello {{guest}}, {{title}} is tomorrow at {{time}}, {{venue}}. Your invitation: {{link}}',
      rw: 'Muraho {{guest}}, {{title}} izaba ejo saa {{time}}, ahari {{venue}}. Ubutumire bwanyu: {{link}}',
    },
  },
  {
    code: 'guest_event_day',
    audience: 'guest',
    channel: 'email',
    offsetDays: 0,
    sendTime: '07:00',
    label: { en: 'On the event day', rw: 'Ku munsi w’ibikorwa' },
    subject: { en: 'Today: {{title}}', rw: 'Uyu munsi: {{title}}' },
    body: {
      en: 'Good morning {{guest}}, {{title}} is today at {{time}}, {{venue}}. We look forward to welcoming you.',
      rw: 'Mutashye {{guest}}, {{title}} ni uyu munsi saa {{time}}, ahari {{venue}}. Turabategereje.',
    },
  },
  {
    code: 'organizer_countdown',
    audience: 'organizer',
    channel: 'in_app',
    offsetDays: -7,
    sendTime: '08:00',
    label: { en: '7-day preparation countdown', rw: 'Kwibutsa kwitegura kwa iminsi 7' },
    subject: { en: '{{title}} is in 7 days', rw: '{{title}} izaba muri iminsi 7' },
    body: {
      en: '{{title}} is in 7 days on {{date}} at {{venue}}. Review your guest list and preparations.',
      rw: '{{title}} izaba muri iminsi 7 ku wa {{date}} ahari {{venue}}. Subirira abatumirwa n’ibitegurwa.',
    },
  },
  {
    code: 'organizer_non_responders',
    audience: 'organizer',
    channel: 'in_app',
    offsetDays: -3,
    sendTime: '08:00',
    label: { en: 'Guests who have not responded', rw: 'Abatumirwa batarasubiza' },
    subject: { en: 'Follow up: {{count}} guests have not responded', rw: 'Kurikirana: {{count}} abatumirwa ntabwo basubije' },
    body: {
      en: '{{count}} guests have not responded to {{title}}. The RSVP deadline is {{deadline}}.',
      rw: '{{count}} abatumirwa ntabwo basubije kuri {{title}}. Igihe ntarengwa cy’RSVP ni {{deadline}}.',
    },
  },
  {
    code: 'organizer_rsvp_deadline',
    audience: 'organizer',
    channel: 'in_app',
    offsetDays: 0,
    sendTime: '08:00',
    label: { en: 'RSVP deadline approaching', rw: 'Igihe ntarengwa cya RSVP kiregereza' },
    subject: { en: 'RSVP deadline for {{title}}', rw: 'Igihe ntarengwa cya RSVP kuri {{title}}' },
    body: {
      en: 'The RSVP deadline for {{title}} is {{deadline}}. Check your confirmed attendance numbers.',
      rw: 'Igihe ntarengwa cya RSVP kuri {{title}} ni {{deadline}}. Reba umubare w’abemeje kubitabira.',
    },
  },
  {
    code: 'organizer_prep',
    audience: 'organizer',
    channel: 'in_app',
    offsetDays: -1,
    sendTime: '08:00',
    label: { en: 'Final preparation reminder', rw: 'Kwibutsa kwitegura kwa nyuma' },
    subject: { en: 'Final preparations for {{title}}', rw: 'Imyiteguro ya nyuma kuri {{title}}' },
    body: {
      en: '{{title}} is tomorrow at {{venue}}. Confirm seating, programme and check-in staff.',
      rw: '{{title}} izaba ejo ahari {{venue}}. Emeza ibyicaro, gahunda n’abakora check-in.',
    },
  },
  {
    code: 'organizer_final_summary',
    audience: 'organizer',
    channel: 'in_app',
    offsetDays: 0,
    sendTime: '06:00',
    label: { en: 'Final event summary', rw: 'Incamake ya nyuma y’ibikorwa' },
    subject: { en: 'Today: {{title}} — final summary', rw: 'Uyu munsi: {{title}} — incamake ya nyuma' },
    body: {
      en: '{{title}} is today at {{venue}}. Review the final attendance and contribution reports.',
      rw: '{{title}} ni uyu munsi ahari {{venue}}. Subirira raporo y’abitabiriye n’imiterere y’inkunga.',
    },
  },
];

const TYPE_BY_CODE = new Map(REMINDER_TYPES.map((item) => [item.code, item]));

/** Converts a wall-clock date/time in a named timezone to a UTC ISO string. */
export function zonedDateTimeToUtc(date: string, time: string, timeZone: string): Date {
  const safeZone = timeZone || 'Africa/Kigali';
  const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : '09:00';
  const wallClock = new Date(`${date}T${safeTime}:00Z`);
  if (Number.isNaN(wallClock.getTime())) return new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(wallClock);
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const asUtc = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
    return new Date(wallClock.getTime() - (asUtc - wallClock.getTime()));
  } catch {
    // Unknown timezone: keep the wall-clock value rather than dropping the job.
    return wallClock;
  }
}

function addDays(dateString: string, days: number): string {
  const base = new Date(`${String(dateString || '').slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return new Date().toISOString().slice(0, 10);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function utcTimestamp(value: Date): string {
  return value.toISOString().slice(0, 19).replace('T', ' ');
}

function render(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => values[key] ?? '');
}

interface EventRow {
  id: number;
  organization_id: number;
  created_by: number;
  title: string;
  event_date: string;
  start_time: string;
  venue_name: string | null;
  timezone: string | null;
  rsvp_deadline: string | null;
}

async function getEvent(eventId: number): Promise<EventRow | null> {
  return queryOne<EventRow>(
    'SELECT id, organization_id, created_by, title, event_date, start_time, venue_name, timezone, rsvp_deadline FROM events WHERE id = ?',
    [eventId],
  );
}

function definitionFor(code: string): ReminderTypeDefinition | undefined {
  return TYPE_BY_CODE.get(code);
}

/** Creates the default schedule rows once per event; never overwrites organizer edits. */
export async function ensureDefaultSchedules(eventId: number): Promise<void> {
  const event = await getEvent(eventId);
  if (!event) return;
  for (const type of REMINDER_TYPES) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM reminder_schedules WHERE event_id = ? AND type_code = ?',
      [eventId, type.code],
    );
    if (existing) continue;
    await execute(
      `INSERT INTO reminder_schedules
        (organization_id, event_id, type_code, audience, channel, offset_days, send_time, enabled, subject_en, subject_rw, body_en, body_rw)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        event.organization_id,
        eventId,
        type.code,
        type.audience,
        type.channel,
        type.offsetDays,
        type.sendTime,
        type.subject.en,
        type.subject.rw,
        type.body.en,
        type.body.rw,
      ],
    );
  }
}

async function queueJob(params: {
  event: EventRow;
  scheduleId?: number | null;
  typeCode: string;
  audience: ReminderAudience;
  channel: MessageChannel;
  recipient: string;
  subject: string;
  body: string;
  language: 'en' | 'rw';
  dueAt: Date;
  invitationId?: number | null;
  guestId?: number | null;
  userId?: number | null;
  dedupe?: string;
}): Promise<boolean> {
  const dueDate = params.dueAt.toISOString().slice(0, 10);
  // Hash the natural key so it always fits the indexed VARCHAR column, even
  // when an alert carries a long detail string.
  const naturalKey = [params.typeCode, params.event.id, params.audience, params.invitationId || params.userId || 0, params.channel, params.dedupe || dueDate]
    .join(':');
  const key = crypto.createHash('sha256').update(naturalKey).digest('hex');
  const dueStamp = utcTimestamp(params.dueAt);
  try {
    await execute(
      `INSERT INTO reminder_jobs
        (organization_id, event_id, schedule_id, invitation_id, guest_id, user_id, type_code, audience, channel,
         recipient, subject, body, language, idempotency_key, status, attempts, max_attempts, next_attempt_at, due_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, 3, ?, ?)`,
      [
        params.event.organization_id,
        params.event.id,
        params.scheduleId || null,
        params.invitationId || null,
        params.guestId || null,
        params.userId || null,
        params.typeCode,
        params.audience,
        params.channel,
        params.recipient,
        params.subject,
        params.body,
        params.language,
        key,
        dueStamp,
        dueStamp,
      ],
    );
    return true;
  } catch {
    // Unique key collision: the reminder is already queued/sent. Idempotent by design.
    return false;
  }
}

interface InvitationRow {
  id: number;
  guest_id: number;
  first_name: string | null;
  last_name: string | null;
  family_name: string | null;
  email: string | null;
  phone: string | null;
  public_token: string;
  response: string | null;
}

/** Queues all enabled scheduled reminders for an event. Safe to call repeatedly. */
export async function queueEventReminderJobs(eventId: number): Promise<{ queued: number }> {
  const event = await getEvent(eventId);
  if (!event) return { queued: 0 };
  await ensureDefaultSchedules(eventId);
  const schedules = await query<any>(
    'SELECT * FROM reminder_schedules WHERE event_id = ? AND enabled = 1',
    [eventId],
  );
  if (!schedules.length) return { queued: 0 };

  const invitations = await query<InvitationRow>(
    `SELECT i.id, i.guest_id, g.first_name, g.last_name, g.family_name, g.email, g.phone, i.public_token, r.response
       FROM invitations i
       INNER JOIN guests g ON g.id = i.guest_id
       LEFT JOIN rsvps r ON r.invitation_id = i.id
      WHERE i.event_id = ?`,
    [eventId],
  );
  const pendingCount = invitations.filter((row) => !row.response || row.response === 'maybe').length;
  const organizer = await queryOne<{ email: string | null; phone: string | null; preferred_language: string | null }>(
    'SELECT email, phone, preferred_language FROM users WHERE id = ?',
    [event.created_by],
  );
  const language: 'en' | 'rw' = organizer?.preferred_language === 'rw' ? 'rw' : 'en';
  const linkBase = `${env.appUrl.replace(/\/$/, '')}/invite/`;
  const valuesFor = (invitation?: InvitationRow): Record<string, string> => ({
    title: event.title,
    date: event.event_date,
    time: event.start_time || '',
    venue: event.venue_name || '',
    deadline: event.rsvp_deadline || event.event_date,
    guest: invitation
      ? [invitation.first_name, invitation.last_name].filter(Boolean).join(' ') || invitation.family_name || 'Guest'
      : 'Organizer',
    link: invitation ? `${linkBase}${invitation.public_token}` : `${env.appUrl}/dashboard`,
    count: String(pendingCount),
  });

  let queued = 0;
  await withTransaction(async () => {
    for (const schedule of schedules) {
      const type = definitionFor(schedule.type_code);
      if (!type) continue;
      const channel = schedule.channel as MessageChannel;
      const subjectTemplate = language === 'rw' ? schedule.subject_rw || type.subject.rw : schedule.subject_en || type.subject.en;
      const bodyTemplate = language === 'rw' ? schedule.body_rw || type.body.rw : schedule.body_en || type.body.en;

      if (type.audience === 'guest') {
        for (const invitation of invitations) {
          if (invitation.response === 'declined') continue;
          const recipient = channel === 'email' ? invitation.email : invitation.phone;
          if (!recipient) continue;
          const pref = await queryOne<{ enabled: number; language: string }>(
            'SELECT enabled, language FROM reminder_preferences WHERE invitation_id = ? AND channel = ?',
            [invitation.id, channel],
          );
          if (pref && !pref.enabled) continue;
          const guestLanguage = pref?.language === 'rw' ? 'rw' : 'en';
          const guestSubjectTemplate =
            guestLanguage === 'rw' ? schedule.subject_rw || type.subject.rw : schedule.subject_en || type.subject.en;
          const guestBodyTemplate =
            guestLanguage === 'rw' ? schedule.body_rw || type.body.rw : schedule.body_en || type.body.en;
          const dueAt =
            schedule.type_code === 'guest_immediate'
              ? new Date()
              : zonedDateTimeToUtc(
                  schedule.type_code === 'guest_event_day' ? event.event_date : addDays(event.event_date, Number(schedule.offset_days)),
                  schedule.send_time,
                  event.timezone || 'Africa/Kigali',
                );
          const ok = await queueJob({
            event,
            scheduleId: schedule.id,
            typeCode: schedule.type_code,
            audience: 'guest',
            channel,
            recipient,
            subject: render(guestSubjectTemplate, valuesFor(invitation)),
            body: render(guestBodyTemplate, valuesFor(invitation)),
            language: guestLanguage,
            dueAt,
            invitationId: invitation.id,
            guestId: invitation.guest_id,
            dedupe: schedule.type_code === 'guest_immediate' ? `invite:${invitation.id}` : undefined,
          });
          if (ok) queued += 1;
        }
      } else {
        const recipient = channel === 'email' ? organizer?.email : channel === 'in_app' ? undefined : organizer?.phone;
        if (channel !== 'in_app' && !recipient) continue;
        const dueAt =
          schedule.type_code === 'organizer_rsvp_deadline' && event.rsvp_deadline
            ? zonedDateTimeToUtc(event.rsvp_deadline, schedule.send_time, event.timezone || 'Africa/Kigali')
            : zonedDateTimeToUtc(
                addDays(event.event_date, Number(schedule.offset_days)),
                schedule.send_time,
                event.timezone || 'Africa/Kigali',
              );
        const ok = await queueJob({
          event,
          scheduleId: schedule.id,
          typeCode: schedule.type_code,
          audience: 'organizer',
          channel,
          recipient: recipient || String(event.created_by),
          subject: render(subjectTemplate, valuesFor()),
          body: render(bodyTemplate, valuesFor()),
          language,
          dueAt,
          userId: event.created_by,
        });
        if (ok) queued += 1;
      }
    }
  });
  return { queued };
}

/** Queues the immediate welcome reminder for one newly generated invitation. */
export async function queueImmediateInvitationReminder(invitationId: number): Promise<void> {
  const invitation = await queryOne<{ event_id: number }>('SELECT event_id FROM invitations WHERE id = ?', [invitationId]);
  if (!invitation) return;
  const event = await getEvent(invitation.event_id);
  if (!event) return;
  await ensureDefaultSchedules(event.id);
  const schedule = await queryOne<any>(
    "SELECT * FROM reminder_schedules WHERE event_id = ? AND type_code = 'guest_immediate' AND enabled = 1",
    [event.id],
  );
  if (!schedule) return;
  const guest = await queryOne<{
    id: number; first_name: string | null; last_name: string | null; family_name: string | null;
    email: string | null; phone: string | null;
  }>(
    'SELECT g.id, g.first_name, g.last_name, g.family_name, g.email, g.phone FROM invitations i INNER JOIN guests g ON g.id = i.guest_id WHERE i.id = ?',
    [invitationId],
  );
  if (!guest) return;
  const channel = schedule.channel as MessageChannel;
  const recipient = channel === 'email' ? guest.email : guest.phone;
  if (!recipient) return;
  const token = await queryOne<{ public_token: string }>('SELECT public_token FROM invitations WHERE id = ?', [invitationId]);
  const values: Record<string, string> = {
    title: event.title,
    date: event.event_date,
    time: event.start_time || '',
    venue: event.venue_name || '',
    deadline: event.rsvp_deadline || event.event_date,
    guest: [guest.first_name, guest.last_name].filter(Boolean).join(' ') || guest.family_name || 'Guest',
    link: `${env.appUrl.replace(/\/$/, '')}/invite/${token?.public_token || ''}`,
    count: '0',
  };
  await queueJob({
    event,
    scheduleId: schedule.id,
    typeCode: 'guest_immediate',
    audience: 'guest',
    channel,
    recipient,
    subject: render(schedule.subject_en || 'You are invited: {{title}}', values),
    body: render(schedule.body_en || 'You are invited to {{title}} on {{date}} at {{time}}, {{venue}}. RSVP: {{link}}', values),
    language: 'en',
    dueAt: new Date(),
    invitationId,
    guestId: guest.id,
    dedupe: `invite:${invitationId}`,
  });
}

/** Event-driven organizer alerts (attendance changes, delivery failures). */
export async function queueOrganizerAlert(
  eventId: number,
  typeCode: 'organizer_attendance_changes' | 'organizer_delivery_failures',
  details: string,
): Promise<void> {
  const event = await getEvent(eventId);
  if (!event) return;
  const organizer = await queryOne<{ preferred_language: string | null }>('SELECT preferred_language FROM users WHERE id = ?', [event.created_by]);
  const language: 'en' | 'rw' = organizer?.preferred_language === 'rw' ? 'rw' : 'en';
  const isFailure = typeCode === 'organizer_delivery_failures';
  const subject = isFailure
    ? language === 'rw'
      ? 'Kunyara kwa ubutumire: {{title}}'
      : 'Delivery failure: {{title}}'
    : language === 'rw'
      ? 'Impinduka mu bitabiriye: {{title}}'
      : 'Attendance change: {{title}}';
  const body = language === 'rw' ? `{{title}}: ${details}` : `{{title}}: ${details}`;
  await queueJob({
    event,
    typeCode,
    audience: 'organizer',
    channel: 'in_app',
    recipient: String(event.created_by),
    subject: render(subject, { title: event.title }),
    body: render(body, { title: event.title }),
    language,
    dueAt: new Date(),
    userId: event.created_by,
    dedupe: `${typeCode}:${details}`,
  });
}

/** Processes a batch of due jobs. Returns counters for observability/tests. */
export async function processReminderJobs(limit = 50): Promise<{ processed: number; sent: number; failed: number }> {
  const now = nowSql();
  const jobs = await query<any>(
    `SELECT * FROM reminder_jobs WHERE status = 'queued' AND next_attempt_at <= ? ORDER BY due_at ASC LIMIT ?`,
    [now, limit],
  );
  let sent = 0;
  let failed = 0;
  let processed = 0;
  for (const job of jobs) {
    const claimed = await execute("UPDATE reminder_jobs SET status = 'processing', updated_at = ? WHERE id = ? AND status = 'queued'", [now, job.id]);
    if (!claimed.affectedRows) continue;
    processed += 1;
    const attemptNumber = Number(job.attempts || 0) + 1;
    let result: DeliveryResult;
    try {
      result = await deliverMessage(job.channel as MessageChannel, {
        recipient: job.recipient,
        subject: job.subject,
        body: job.body || '',
        language: job.language === 'rw' ? 'rw' : 'en',
        userId: job.user_id,
        organizationId: job.organization_id,
        notificationType: job.type_code,
        linkUrl: null,
      });
    } catch (error) {
      result = { status: 'failed', provider: 'unknown', error: (error as Error).message };
    }
    await execute(
      `INSERT INTO reminder_attempts (job_id, attempt_number, provider, channel, status, provider_reference, error)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [job.id, attemptNumber, result.provider, job.channel, result.status, result.providerReference || null, result.error || null],
    );
    const stamp = nowSql();
    if (result.status === 'failed') {
      const maxAttempts = Number(job.max_attempts || 3);
      if (attemptNumber >= maxAttempts) {
        await execute(
          "UPDATE reminder_jobs SET status = 'failed', attempts = ?, last_error = ?, provider = ?, updated_at = ? WHERE id = ?",
          [attemptNumber, result.error || 'Delivery failed', result.provider, stamp, job.id],
        );
        failed += 1;
      } else {
        const retryAt = new Date(Date.now() + Math.min(60, 2 ** attemptNumber) * 60_000);
        await execute(
          `UPDATE reminder_jobs SET status = 'queued', attempts = ?, last_error = ?, provider = ?, next_attempt_at = ?, updated_at = ? WHERE id = ?`,
          [attemptNumber, result.error || 'Delivery failed', result.provider, utcTimestamp(retryAt), stamp, job.id],
        );
      }
    } else {
      await execute(
        `UPDATE reminder_jobs SET status = ?, attempts = ?, provider = ?, provider_reference = ?, sent_at = ?, delivered_at = ?, updated_at = ? WHERE id = ?`,
        [
          result.status,
          attemptNumber,
          result.provider,
          result.providerReference || null,
          stamp,
          result.status === 'delivered' ? stamp : null,
          stamp,
          job.id,
        ],
      );
      sent += 1;
    }
  }
  return { processed, sent, failed };
}

/** Queues reminders for published events that do not have schedules yet (catch-up). */
export async function ensureReminderCoverage(): Promise<void> {
  const events = await query<{ id: number }>(
    "SELECT id FROM events WHERE status IN ('published', 'ongoing') AND event_date >= date('now') LIMIT 100",
  );
  for (const event of events) {
    await ensureDefaultSchedules(event.id);
  }
}

let workerTimer: ReturnType<typeof setInterval> | null = null;
let running = false;
let coverageCounter = 0;

/** Starts the in-process worker. Safe to call once at server bootstrap. */
export function startReminderWorker(): void {
  if (!env.reminderWorkerEnabled || workerTimer) return;
  void ensureReminderCoverage().catch(() => undefined);
  workerTimer = setInterval(() => {
    if (running) return;
    running = true;
    void (async () => {
      try {
        await processReminderJobs();
        coverageCounter += 1;
        if (coverageCounter % 10 === 1) await ensureReminderCoverage();
      } catch (error) {
        console.error('Reminder worker error:', (error as Error).message);
      } finally {
        running = false;
      }
    })();
  }, env.reminderWorkerIntervalSeconds * 1000);
  workerTimer.unref?.();
}

export function stopReminderWorker(): void {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
}
