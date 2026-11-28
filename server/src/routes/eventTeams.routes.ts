import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import {
  EVENT_TEAM_ROLES,
  EVENT_TEAM_ROLE_LABELS,
  EVENT_TEAM_ROLE_PERMISSIONS,
  assertEventPermission,
  requireAuth,
} from '../middleware/rbac.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';
import { generatePublicToken, hashToken } from '../utils/tokens.ts';

export const eventTeamsRouter = Router();
export const teamInvitesRouter = Router();

const assignSchema = z
  .object({
    userId: z.number().int().positive().nullable().default(null),
    email: z.string().trim().email().max(190).optional(),
    role: z.enum(EVENT_TEAM_ROLES),
  })
  .refine((value) => Boolean(value.userId || value.email), {
    message: 'Provide a user ID or an email address.',
  });

function formatMember(row: any) {
  return {
    id: row.id,
    eventId: row.event_id,
    userId: row.user_id,
    invitedEmail: row.invited_email,
    name: row.first_name ? `${row.first_name} ${row.last_name}` : row.invited_email,
    email: row.email || row.invited_email,
    role: row.role,
    roleLabel: EVENT_TEAM_ROLE_LABELS[row.role] || row.role,
    permissions: EVENT_TEAM_ROLE_PERMISSIONS[row.role] || [],
    status: row.status,
    joinedAt: row.joined_at,
    createdAt: row.created_at,
  };
}

eventTeamsRouter.use(requireAuth);

eventTeamsRouter.get('/:eventId/team', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'team.manage'))) return;
  const rows = await query(
    `SELECT m.*, u.first_name, u.last_name, u.email
     FROM event_team_members m
     LEFT JOIN users u ON u.id = m.user_id
     WHERE m.event_id = ? AND m.status != 'removed'
     ORDER BY CASE m.status WHEN 'active' THEN 0 ELSE 1 END, m.id ASC`,
    [eventId],
  );
  res.json({
    members: rows.map(formatMember),
    availableRoles: EVENT_TEAM_ROLES.map((role) => ({
      role,
      label: EVENT_TEAM_ROLE_LABELS[role],
      permissions: EVENT_TEAM_ROLE_PERMISSIONS[role],
    })),
  });
});

eventTeamsRouter.post('/:eventId/team', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'team.manage'))) return;
  const parsed = assignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team assignment.' });
    return;
  }

  const event = await queryOne<{ id: number; organization_id: number; title: string }>(
    'SELECT id, organization_id, title FROM events WHERE id = ?',
    [eventId],
  );
  if (!event) {
    res.status(404).json({ error: 'Event not found.' });
    return;
  }

  const email = parsed.data.email?.trim().toLowerCase() || null;
  let userId = parsed.data.userId;
  if (userId) {
    const user = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ?', [userId]);
    if (!user) {
      res.status(404).json({ error: 'That user account does not exist.' });
      return;
    }
  } else if (email) {
    const user = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
    if (user) userId = Number(user.id);
  }

  const duplicate = await queryOne<{ id: number }>(
    `SELECT id FROM event_team_members
     WHERE event_id = ? AND status != 'removed'
       AND ((? IS NOT NULL AND user_id = ?) OR (? IS NOT NULL AND invited_email = ?))
     LIMIT 1`,
    [eventId, userId, userId, email, email],
  );
  if (duplicate) {
    res.status(409).json({ error: 'This person is already on the event team.' });
    return;
  }

  const rawToken = generatePublicToken('team');
  const timestamp = nowSql();
  const isDirectAssignment = Boolean(userId && !email);
  const ins = await execute(
    `INSERT INTO event_team_members
      (event_id, organization_id, user_id, invited_email, role, status, invitation_token, invitation_token_hash, invited_by, joined_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eventId,
      req.authUser!.organizationId,
      userId,
      !isDirectAssignment ? email : null,
      parsed.data.role,
      isDirectAssignment ? 'active' : 'invited',
      isDirectAssignment ? null : rawToken,
      hashToken(rawToken),
      req.authUser!.id,
      isDirectAssignment ? timestamp : null,
      timestamp,
      timestamp,
    ],
  );

  if (userId) {
    await deliverNotification({
      userId,
      organizationId: event.organization_id,
      type: 'team_assignment',
      title: isDirectAssignment ? 'You joined an event team' : 'Event team invitation',
      message: `You were ${isDirectAssignment ? 'assigned' : 'invited'} as ${EVENT_TEAM_ROLE_LABELS[parsed.data.role]} for ${event.title}.`,
      linkUrl: isDirectAssignment ? `/dashboard/planner?eventId=${eventId}` : `/team-invite/${rawToken}`,
    });
  }

  await logActivity({
    userId: req.authUser!.id,
    organizationId: event.organization_id,
    action: 'event_team.member_invited',
    entityType: 'event_team_member',
    entityId: ins.insertId,
    details: { eventId, role: parsed.data.role, direct: isDirectAssignment },
    ipAddress: req.ip,
  });

  const member = await queryOne('SELECT m.*, u.first_name, u.last_name, u.email FROM event_team_members m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?', [ins.insertId]);
  res.status(201).json({
    member: formatMember(member),
    inviteUrl: isDirectAssignment ? null : `/team-invite/${rawToken}`,
  });
});

eventTeamsRouter.patch('/:eventId/team/:memberId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'team.manage'))) return;
  const existing = await queryOne<any>(
    'SELECT * FROM event_team_members WHERE id = ? AND event_id = ? AND status != ?',
    [Number(req.params.memberId), eventId, 'removed'],
  );
  if (!existing) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  const parsed = z
    .object({
      role: z.enum(EVENT_TEAM_ROLES).optional(),
      status: z.enum(['invited', 'active', 'removed']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
    return;
  }
  if (parsed.data.status === 'active' && !existing.user_id) {
    res.status(400).json({ error: 'An invitation must be accepted before it can be activated.' });
    return;
  }
  const sets: string[] = [];
  const values: any[] = [];
  if (parsed.data.role) {
    sets.push('role = ?');
    values.push(parsed.data.role);
  }
  if (parsed.data.status) {
    sets.push('status = ?');
    values.push(parsed.data.status);
    if (parsed.data.status === 'active') {
      sets.push('joined_at = COALESCE(joined_at, ?)');
      values.push(nowSql());
    }
  }
  if (sets.length === 0) {
    res.status(400).json({ error: 'No fields to update.' });
    return;
  }
  await execute(
    `UPDATE event_team_members SET ${sets.join(', ')}, updated_at = ? WHERE id = ? AND event_id = ?`,
    [...values, nowSql(), existing.id, eventId],
  );
  const member = await queryOne('SELECT m.*, u.first_name, u.last_name, u.email FROM event_team_members m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?', [existing.id]);
  res.json({ member: formatMember(member) });
});

eventTeamsRouter.delete('/:eventId/team/:memberId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'team.manage'))) return;
  const result = await execute(
    'DELETE FROM event_team_members WHERE id = ? AND event_id = ?',
    [Number(req.params.memberId), eventId],
  );
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Team member not found.' });
    return;
  }
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'event_team.member_removed',
    entityType: 'event_team_member',
    entityId: Number(req.params.memberId),
    details: { eventId },
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

/** A signed-in person's per-event assignments, used by the team dashboard. */
eventTeamsRouter.get('/mine/assignments', async (req, res) => {
  const rows = await query(
    `SELECT m.*, e.title AS event_title, e.event_date, e.venue_name, o.name AS organization_name
     FROM event_team_members m
     INNER JOIN events e ON e.id = m.event_id
     INNER JOIN organizations o ON o.id = m.organization_id
     WHERE m.user_id = ? AND m.status = 'active'
     ORDER BY e.event_date ASC, m.id DESC`,
    [req.authUser!.id],
  );
  res.json({
    assignments: rows.map((row: any) => ({
      ...formatMember(row),
      eventTitle: row.event_title,
      eventDate: row.event_date,
      venueName: row.venue_name,
      organizationName: row.organization_name,
    })),
  });
});

teamInvitesRouter.get('/team-invites/:token', publicRateLimiter, async (req, res) => {
  const row = await queryOne<any>(
    `SELECT m.id, m.role, m.status, m.invited_email, e.title AS event_title, e.event_date, o.name AS organization_name
     FROM event_team_members m
     INNER JOIN events e ON e.id = m.event_id
     INNER JOIN organizations o ON o.id = m.organization_id
     WHERE m.invitation_token_hash = ? AND m.status = 'invited'`,
    [hashToken(req.params.token)],
  );
  if (!row) {
    res.status(404).json({ error: 'This invitation is no longer available.' });
    return;
  }
  res.json({
    invitation: {
      role: row.role,
      roleLabel: EVENT_TEAM_ROLE_LABELS[row.role],
      permissions: EVENT_TEAM_ROLE_PERMISSIONS[row.role],
      eventTitle: row.event_title,
      eventDate: row.event_date,
      organizationName: row.organization_name,
    },
  });
});

teamInvitesRouter.post('/team-invites/:token/accept', publicRateLimiter, requireAuth, async (req, res) => {
  const row = await queryOne<any>(
    'SELECT * FROM event_team_members WHERE invitation_token_hash = ? AND status = ?',
    [hashToken(req.params.token), 'invited'],
  );
  if (!row) {
    res.status(404).json({ error: 'This invitation is no longer available.' });
    return;
  }
  if (row.invited_email && row.invited_email !== req.authUser!.email.toLowerCase()) {
    res.status(403).json({ error: 'This invitation was sent to a different email address.' });
    return;
  }
  if (row.user_id && Number(row.user_id) !== req.authUser!.id) {
    res.status(403).json({ error: 'This invitation belongs to another account.' });
    return;
  }
  const timestamp = nowSql();
  await execute(
    'UPDATE event_team_members SET user_id = ?, status = ?, joined_at = ?, updated_at = ? WHERE id = ?',
    [req.authUser!.id, 'active', timestamp, timestamp, row.id],
  );
  await deliverNotification({
    userId: req.authUser!.id,
    organizationId: row.organization_id,
    type: 'team_assignment',
    title: 'Team invitation accepted',
    message: `You are now ${EVENT_TEAM_ROLE_LABELS[row.role]} for this event.`,
    linkUrl: `/dashboard/planner?eventId=${row.event_id}`,
  });
  res.json({ ok: true, eventId: row.event_id, role: row.role });
});
