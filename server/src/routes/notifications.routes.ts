import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import { getReadableEventIds, idInClause, requireAuth, requirePermission } from '../middleware/rbac.ts';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_LABELS,
  isExternalNotificationConfigured,
  notifyEventStakeholders,
} from '../utils/notifications.ts';

const router = Router();
router.use(requireAuth);

function safeTypes(value: string | null | undefined): Record<string, boolean> {
  try {
    return value ? { ...DEFAULT_NOTIFICATION_PREFERENCES, ...JSON.parse(value) } : { ...DEFAULT_NOTIFICATION_PREFERENCES };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

router.get('/', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit || 60), 1), 100);
  const conditions = ['user_id = ?'];
  const params: any[] = [req.authUser!.id];
  if (req.query.type) {
    conditions.push('type = ?');
    params.push(String(req.query.type));
  }
  if (req.query.unread === 'true') conditions.push('is_read = 0');
  params.push(limit);
  const notifications = await query(
    `SELECT * FROM notifications WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT ?`,
    params,
  );
  res.json({
    notifications,
    delivery: { externalConfigured: isExternalNotificationConfigured() },
    types: NOTIFICATION_TYPE_LABELS,
  });
});

router.get('/summary', async (req, res) => {
  const counts = await query<{ type: string; total: number; unread: number }>(
    'SELECT type, COUNT(*) AS total, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread FROM notifications WHERE user_id = ? GROUP BY type',
    [req.authUser!.id],
  );
  const totals = counts.reduce(
    (acc, row) => ({
      total: acc.total + Number(row.total),
      unread: acc.unread + Number(row.unread),
    }),
    { total: 0, unread: 0 },
  );
  res.json({ ...totals, byType: counts });
});

router.get('/delivery-status', async (_req, res) => {
  const queued = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM notification_outbox WHERE status = 'queued'",
    [],
  );
  res.json({
    externalConfigured: isExternalNotificationConfigured(),
    queued: Number(queued?.count || 0),
    note: isExternalNotificationConfigured()
      ? 'External delivery is prepared when a provider is configured.'
      : 'In-app notifications only. No external messages are sent.',
  });
});

router.get('/preferences', async (req, res) => {
  const row = await queryOne<any>('SELECT * FROM notification_preferences WHERE user_id = ?', [req.authUser!.id]);
  res.json({
    preferences: {
      inAppEnabled: row ? Boolean(row.in_app_enabled) : true,
      emailEnabled: row ? Boolean(row.email_enabled) : false,
      types: safeTypes(row?.types_json),
      digestFrequency: row?.digest_frequency || 'instant',
      quietHours: safeJsonObject(row?.quiet_hours_json),
    },
    availableTypes: NOTIFICATION_TYPES.map((type) => ({ type, label: NOTIFICATION_TYPE_LABELS[type] })),
    externalConfigured: isExternalNotificationConfigured(),
  });
});

function safeJsonObject(value: string | null | undefined): Record<string, string> {
  try {
    return value ? JSON.parse(value) : { start: '22:00', end: '07:00' };
  } catch {
    return { start: '22:00', end: '07:00' };
  }
}

router.put('/preferences', async (req, res) => {
  const parsed = z
    .object({
      inAppEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      types: z.record(z.string(), z.boolean()).optional(),
      digestFrequency: z.enum(['instant', 'daily', 'weekly']).optional(),
      quietHours: z.object({ start: z.string().max(5), end: z.string().max(5) }).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid preferences.' });
    return;
  }
  const existing = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM notification_preferences WHERE user_id = ?',
    [req.authUser!.id],
  );
  const types = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(parsed.data.types || {}) };
  const values = [
    parsed.data.inAppEnabled === undefined ? 1 : parsed.data.inAppEnabled ? 1 : 0,
    parsed.data.emailEnabled ? 1 : 0,
    JSON.stringify(types),
    parsed.data.digestFrequency || 'instant',
    JSON.stringify(parsed.data.quietHours || { start: '22:00', end: '07:00' }),
    req.authUser!.organizationId || null,
    nowSql(),
  ];
  if (existing) {
    await execute(
      `UPDATE notification_preferences SET in_app_enabled = ?, email_enabled = ?, types_json = ?,
        digest_frequency = ?, quiet_hours_json = ?, organization_id = ?, updated_at = ? WHERE user_id = ?`,
      [...values, req.authUser!.id],
    );
  } else {
    await execute(
      `INSERT INTO notification_preferences
        (user_id, organization_id, in_app_enabled, email_enabled, types_json, digest_frequency, quiet_hours_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.authUser!.id, ...values.slice(5, 6), values[0], values[1], values[2], values[3], values[4], nowSql(), nowSql()],
    );
  }
  res.json({ ok: true });
});

router.post('/:id/read', async (req, res) => {
  const result = await execute(
    'UPDATE notifications SET is_read = 1, updated_at = ? WHERE id = ? AND user_id = ?',
    [nowSql(), Number(req.params.id), req.authUser!.id],
  );
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

router.post('/mark-read', async (req, res) => {
  const parsed = z.object({ ids: z.array(z.number().int().positive()).optional() }).safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notification selection.' });
    return;
  }
  if (parsed.data.ids?.length) {
    const placeholders = parsed.data.ids.map(() => '?').join(', ');
    await execute(
      `UPDATE notifications SET is_read = 1, updated_at = ? WHERE user_id = ? AND id IN (${placeholders})`,
      [nowSql(), req.authUser!.id, ...parsed.data.ids],
    );
  } else {
    await execute('UPDATE notifications SET is_read = 1, updated_at = ? WHERE user_id = ?', [
      nowSql(),
      req.authUser!.id,
    ]);
  }
  res.json({ ok: true });
});

/** Organizer-triggered "upcoming event" reminders, deduplicated per day. */
router.post('/generate-upcoming', requirePermission('events.edit'), async (req, res) => {
  const days = Math.min(Math.max(Number(req.body?.days || 7), 1), 30);
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const orgId = req.authUser!.organizationId;
  if (!orgId) {
    res.json({ generated: 0, externalConfigured: isExternalNotificationConfigured() });
    return;
  }
  const readable = await getReadableEventIds(req.authUser!, orgId);
  if (readable.length === 0) {
    res.json({ generated: 0, externalConfigured: isExternalNotificationConfigured() });
    return;
  }
  const scope = idInClause('id', readable);
  const events = await query<any>(
    `SELECT id, title, event_date, start_time, organization_id, created_by
     FROM events
     WHERE status = 'published' AND event_date >= ? AND event_date <= ? AND ${scope.sql}
     ORDER BY event_date ASC LIMIT 100`,
    [today, until, ...scope.params],
  );
  let generated = 0;
  for (const event of events) {
    const linkUrl = `/dashboard/events/${event.id}`;
    const already = await queryOne<{ id: number }>(
      `SELECT id FROM notifications WHERE user_id = ? AND type = 'event_upcoming' AND link_url = ? AND created_at >= ? LIMIT 1`,
      [Number(event.created_by), linkUrl, `${today} 00:00:00`],
    );
    if (already) continue;
    generated += await notifyEventStakeholders({
      eventId: event.id,
      organizationId: event.organization_id,
      type: 'event_upcoming',
      title: 'Upcoming event',
      message: `${event.title} is on ${event.event_date}${event.start_time ? ` at ${event.start_time}` : ''}. Review your final preparations.`,
      linkUrl,
    });
  }
  res.json({ generated, externalConfigured: isExternalNotificationConfigured() });
});

export default router;
