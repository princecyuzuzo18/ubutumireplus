import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../database/db.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import {
  ensureDefaultSchedules,
  queueEventReminderJobs,
  REMINDER_TYPES,
} from '../services/reminderEngine.ts';

const router = Router();

function positiveId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const scheduleUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  channel: z.enum(['email', 'sms', 'whatsapp', 'in_app']).optional(),
  offsetDays: z.number().int().min(-365).max(365).optional(),
  sendTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  subjectEn: z.string().trim().max(255).optional(),
  subjectRw: z.string().trim().max(255).optional(),
  bodyEn: z.string().trim().max(2000).optional(),
  bodyRw: z.string().trim().max(2000).optional(),
});

// ---------------------------------------------------------------------------
// Organizer endpoints
// ---------------------------------------------------------------------------

router.get('/events/:eventId/reminders/schedules', requireAuth, async (req, res) => {
  const eventId = positiveId(req.params.eventId);
  if (!eventId) return res.status(400).json({ error: 'Invalid event id.' });
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  try {
    await ensureDefaultSchedules(eventId);
    const rows = await query<any>('SELECT * FROM reminder_schedules WHERE event_id = ? ORDER BY id ASC', [eventId]);
    return res.json({
      schedules: rows.map((row) => ({
        id: row.id,
        code: row.type_code,
        labelEn: REMINDER_TYPES.find((type) => type.code === row.type_code)?.label.en || row.type_code,
        labelRw: REMINDER_TYPES.find((type) => type.code === row.type_code)?.label.rw || row.type_code,
        audience: row.audience,
        channel: row.channel,
        offsetDays: row.offset_days,
        sendTime: row.send_time,
        enabled: Boolean(row.enabled),
        subjectEn: row.subject_en,
        subjectRw: row.subject_rw,
        bodyEn: row.body_en,
        bodyRw: row.body_rw,
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

router.put('/events/:eventId/reminders/schedules/:code', requireAuth, async (req, res) => {
  const eventId = positiveId(req.params.eventId);
  if (!eventId) return res.status(400).json({ error: 'Invalid event id.' });
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  const parsed = scheduleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid schedule.' });
  }
  const code = String(req.params.code || '');
  if (!REMINDER_TYPES.some((type) => type.code === code)) {
    return res.status(404).json({ error: 'Unknown reminder type.' });
  }
  try {
    await ensureDefaultSchedules(eventId);
    const patch = parsed.data;
    const assignments: string[] = [];
    const values: unknown[] = [];
    const add = (column: string, value: unknown) => {
      assignments.push(`${column} = ?`);
      values.push(value);
    };
    if (patch.enabled !== undefined) add('enabled', patch.enabled ? 1 : 0);
    if (patch.channel !== undefined) add('channel', patch.channel);
    if (patch.offsetDays !== undefined) add('offset_days', patch.offsetDays);
    if (patch.sendTime !== undefined) add('send_time', patch.sendTime);
    if (patch.subjectEn !== undefined) add('subject_en', patch.subjectEn);
    if (patch.subjectRw !== undefined) add('subject_rw', patch.subjectRw);
    if (patch.bodyEn !== undefined) add('body_en', patch.bodyEn);
    if (patch.bodyRw !== undefined) add('body_rw', patch.bodyRw);
    if (!assignments.length) return res.json({ ok: true });
    add('updated_at', new Date().toISOString().slice(0, 19).replace('T', ' '));
    values.push(eventId, code);
    await execute(
      `UPDATE reminder_schedules SET ${assignments.join(', ')} WHERE event_id = ? AND type_code = ?`,
      values,
    );
    await logActivity({
      userId: req.authUser!.id,
      organizationId: req.authUser!.organizationId,
      action: 'reminder.schedule_updated',
      entityType: 'event',
      entityId: String(eventId),
      details: { code, ...patch },
      ipAddress: req.ip,
    });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/events/:eventId/reminders/queue', requireAuth, async (req, res) => {
  const eventId = positiveId(req.params.eventId);
  if (!eventId) return res.status(400).json({ error: 'Invalid event id.' });
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  try {
    const result = await queueEventReminderJobs(eventId);
    await logActivity({
      userId: req.authUser!.id,
      organizationId: req.authUser!.organizationId,
      action: 'reminders.queued',
      entityType: 'event',
      entityId: String(eventId),
      details: result,
      ipAddress: req.ip,
    });
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/events/:eventId/reminders/jobs', requireAuth, async (req, res) => {
  const eventId = positiveId(req.params.eventId);
  if (!eventId) return res.status(400).json({ error: 'Invalid event id.' });
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  const status = String(req.query.status || '').trim();
  if (status && !['queued', 'processing', 'sent', 'delivered', 'failed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status filter.' });
  }
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const jobs = await query<any>(
      `SELECT id, invitation_id, type_code, audience, channel, recipient, language, status, attempts, max_attempts,
              provider, provider_reference, last_error, due_at, next_attempt_at, sent_at, delivered_at, created_at
         FROM reminder_jobs WHERE event_id = ? ${status ? 'AND status = ?' : ''}
        ORDER BY created_at DESC LIMIT ?`,
      status ? [eventId, status, limit] : [eventId, limit],
    );
    return res.json({ jobs });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/events/:eventId/reminders/summary', requireAuth, async (req, res) => {
  const eventId = positiveId(req.params.eventId);
  if (!eventId) return res.status(400).json({ error: 'Invalid event id.' });
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  try {
    const rows = await query<{ status: string; count: number }>(
      'SELECT status, COUNT(*) AS count FROM reminder_jobs WHERE event_id = ? GROUP BY status',
      [eventId],
    );
    const attempts = await queryOne<{ count: number }>(
      'SELECT COUNT(*) AS count FROM reminder_attempts a INNER JOIN reminder_jobs j ON j.id = a.job_id WHERE j.event_id = ?',
      [eventId],
    );
    const summary: Record<string, number> = {
      queued: 0, processing: 0, sent: 0, delivered: 0, failed: 0, cancelled: 0,
    };
    for (const row of rows) summary[row.status] = Number(row.count);
    return res.json({ summary, attempts: Number(attempts?.count || 0) });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

// ---------------------------------------------------------------------------
// Guest preferences via secure token (no account required)
// ---------------------------------------------------------------------------

async function findInvitation(token: string): Promise<{ id: number; event_id: number; guest_id: number } | null> {
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(token)) return null;
  return queryOne<{ id: number; event_id: number; guest_id: number }>(
    'SELECT id, event_id, guest_id FROM invitations WHERE public_token = ?',
    [token],
  );
}

router.get('/invite/:token/reminder-preferences', publicRateLimiter, async (req, res) => {
  const invitation = await findInvitation(String(req.params.token || ''));
  if (!invitation) return res.status(404).json({ error: 'Invitation not found.' });
  try {
    const rows = await query<any>(
      'SELECT channel, language, enabled FROM reminder_preferences WHERE invitation_id = ?',
      [invitation.id],
    );
    return res.json({ preferences: rows });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

router.put('/invite/:token/reminder-preferences', publicRateLimiter, async (req, res) => {
  const invitation = await findInvitation(String(req.params.token || ''));
  if (!invitation) return res.status(404).json({ error: 'Invitation not found.' });
  const parsed = z
    .object({
      channel: z.enum(['email', 'sms', 'whatsapp', 'in_app']),
      enabled: z.boolean(),
      language: z.enum(['en', 'rw']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid preferences.' });
  const { channel, enabled, language } = parsed.data;
  try {
    const event = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [invitation.event_id]);
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM reminder_preferences WHERE invitation_id = ? AND channel = ?',
      [invitation.id, channel],
    );
    if (existing) {
      await execute(
        'UPDATE reminder_preferences SET enabled = ?, language = COALESCE(?, language), opted_out_at = ?, updated_at = ? WHERE id = ?',
        [enabled ? 1 : 0, language || null, enabled ? null : stamp, stamp, existing.id],
      );
    } else {
      await execute(
        `INSERT INTO reminder_preferences (organization_id, event_id, invitation_id, guest_id, channel, language, enabled, opted_out_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          event?.organization_id || 0,
          invitation.event_id,
          invitation.id,
          invitation.guest_id,
          channel,
          language || 'en',
          enabled ? 1 : 0,
          enabled ? null : stamp,
        ],
      );
    }
    // Future queued jobs for this invitation/channel are cancelled immediately.
    await execute(
      `UPDATE reminder_jobs SET status = 'cancelled', updated_at = ?
        WHERE invitation_id = ? AND channel = ? AND status = 'queued'`,
      [stamp, invitation.id, channel],
    );
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
