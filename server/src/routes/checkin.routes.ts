import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { notifyEventStakeholders } from '../utils/notifications.ts';
import { neutralizeSpreadsheetCell } from '../utils/spreadsheet.ts';

const router = Router();
router.use(requireAuth);

const CHECKIN_LOG_SQL = `
  SELECT ci.*, g.first_name, g.last_name, g.family_name, g.reference_code,
    i.status AS invitation_status, i.authorized_guest_count, g.accompanying_guests_allowed,
    (SELECT r.response FROM rsvps r WHERE r.invitation_id = i.id ORDER BY r.id DESC LIMIT 1) AS rsvp_response,
    u.first_name AS staff_first_name, u.last_name AS staff_last_name
   FROM check_ins ci
   INNER JOIN guests g ON g.id = ci.guest_id
   LEFT JOIN invitations i ON i.id = ci.invitation_id OR i.guest_id = g.id
   INNER JOIN users u ON u.id = ci.checked_in_by
   WHERE ci.event_id = ?
   ORDER BY ci.checked_in_at DESC, ci.id DESC`;

function csvCell(value: unknown): string {
  return `"${neutralizeSpreadsheetCell(value).replace(/"/g, '""')}"`;
}

router.get('/event/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'checkin.scan'))) return;

  const logs = await query<any>(CHECKIN_LOG_SQL, [eventId]);

  const summary = await queryOne<any>(
    `SELECT
      (SELECT COUNT(*) FROM guests WHERE event_id = ?) AS total_guests,
      (SELECT COUNT(*) FROM rsvps WHERE event_id = ? AND response = 'accepted') AS total_accepted,
      (SELECT COALESCE(SUM(attendee_count), 0) FROM rsvps WHERE event_id = ? AND response = 'accepted') AS total_accepted_attendees,
      (SELECT COUNT(DISTINCT guest_id) FROM check_ins WHERE event_id = ?) AS total_checked_in,
      (SELECT COALESCE(SUM(latest_cnt), 0) FROM (
        SELECT MAX(attendees_checked_in) AS latest_cnt
        FROM check_ins
        WHERE event_id = ?
        GROUP BY guest_id
      ) t) AS total_checked_in_attendees`,
    [eventId, eventId, eventId, eventId, eventId],
  );

  res.json({ logs, summary });
});

/** Real attendance rows only, exported for the event's authorized staff. */
router.get('/event/:eventId/export', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'checkin.scan'))) return;

  const rows = await query<any>(CHECKIN_LOG_SQL, [eventId]);
  const header = [
    'Check-in ID',
    'Guest',
    'Reference',
    'Invitation Status',
    'RSVP Response',
    'Attendees Checked In',
    'Max Authorized',
    'Override',
    'Reason / Notes',
    'Checked In By',
    'Checked In At',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) {
    const maxAllowed = Number(row.authorized_guest_count || 1 + Number(row.accompanying_guests_allowed || 0));
    lines.push(
      [
        row.id,
        [row.first_name, row.last_name].filter(Boolean).join(' '),
        row.reference_code,
        row.invitation_status,
        row.rsvp_response,
        row.attendees_checked_in,
        maxAllowed,
        row.is_override ? 'yes' : 'no',
        row.notes,
        [row.staff_first_name, row.staff_last_name].filter(Boolean).join(' '),
        row.checked_in_at,
      ]
        .map(csvCell)
        .join(','),
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="attendance-event-${eventId}.csv"`);
  res.send(lines.join('\r\n'));
});

router.post('/verify', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    code: z.string().trim().min(3).max(200),
    attendeesCount: z.number().int().min(1).max(50).optional().default(1),
    commitCheckIn: z.boolean().optional().default(true),
    forceOverride: z.boolean().optional().default(false),
    overrideReason: z.string().trim().min(5).max(255).optional(),
    notes: z.string().trim().max(255).optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid QR code or guest reference.' });
    return;
  }

  const { eventId, code, attendeesCount, commitCheckIn, forceOverride, overrideReason, notes } = parsed.data;
  // Event-level assignment is checked, not just organization membership. A
  // person must be assigned to THIS event with check-in permission.
  if (!(await assertEventPermission(req, res, eventId, 'checkin.scan'))) return;

  if (forceOverride && !overrideReason) {
    res.status(400).json({
      valid: false,
      status: 'override_reason_required',
      message: 'A clear reason is required before overriding a gate check-in.',
    });
    return;
  }

  const eventRow = await queryOne<{ enable_checkin: number; allow_accompanying_guests: number }>(
    'SELECT enable_checkin, allow_accompanying_guests FROM events WHERE id = ?',
    [eventId],
  );
  if (!eventRow) {
    res.status(404).json({ valid: false, status: 'invalid', message: 'Sorry, this invitation could not be verified.' });
    return;
  }
  if (eventRow.enable_checkin === 0) {
    res.status(403).json({ valid: false, status: 'disabled', message: 'Gate check-in is disabled for this event.' });
    return;
  }

  // Match opaque qr_token, public_token, or reference_code scoped strictly to this event
  const match = await queryOne<any>(
    `SELECT q.id AS qr_code_id, q.qr_token, q.is_active, q.status AS qr_status,
      i.id AS invitation_id, i.status AS invitation_status, i.authorized_guest_count,
      g.id AS guest_id, g.first_name, g.last_name, g.family_name, g.accompanying_guests_allowed, g.reference_code,
      r.response AS rsvp_response, r.attendee_count AS rsvp_attendee_count
     FROM qr_codes q
     INNER JOIN invitations i ON i.id = q.invitation_id
     INNER JOIN guests g ON g.id = q.guest_id
     LEFT JOIN rsvps r ON r.invitation_id = i.id
     WHERE q.event_id = ? AND (q.qr_token = ? OR i.public_token = ? OR UPPER(g.reference_code) = UPPER(?))
     LIMIT 1`,
    [eventId, code, code, code],
  );

  if (!match) {
    res.status(404).json({
      valid: false,
      status: 'invalid',
      message: 'Sorry, this invitation could not be verified.',
    });
    return;
  }

  if (!match.is_active || match.qr_status === 'revoked') {
    res.status(400).json({
      valid: false,
      status: 'invalid',
      message: 'Sorry, this invitation could not be verified.',
    });
    return;
  }

  const rawMax = Number(match.authorized_guest_count || 1 + Number(match.accompanying_guests_allowed || 0));
  const maxAllowed = eventRow.allow_accompanying_guests === 0 ? 1 : Math.max(1, rawMax);

  const guestPayload = {
    id: match.guest_id,
    invitationId: match.invitation_id,
    firstName: match.first_name,
    lastName: match.last_name,
    familyName: match.family_name,
    referenceCode: match.reference_code,
    maxAttendees: maxAllowed,
    rsvpResponse: match.rsvp_response || 'pending',
    rsvpAttendeeCount: match.rsvp_attendee_count ?? null,
  };

  if (match.rsvp_response !== 'accepted' && !forceOverride) {
    res.status(200).json({
      valid: false,
      status: 'not_confirmed',
      message: 'Attendance has not been confirmed. Please contact the event organizer.',
      guest: guestPayload,
    });
    return;
  }

  // A regenerated QR token is a new code for the SAME guest. Block duplicates
  // by invitation and guest as well, scoped to this event.
  const existingCheckIn = await queryOne<any>(
    `SELECT id, checked_in_at, attendees_checked_in, notes, is_override
      FROM check_ins
      WHERE event_id = ? AND (qr_code_id = ? OR invitation_id = ? OR guest_id = ?)
      ORDER BY checked_in_at DESC, id DESC LIMIT 1`,
    [eventId, match.qr_code_id, match.invitation_id, match.guest_id],
  );

  if (existingCheckIn && !forceOverride) {
    res.json({
      valid: true,
      status: 'already_checked_in',
      message: 'This invitation has already been used.',
      guest: guestPayload,
      existingCheckIn,
    });
    return;
  }

  if (attendeesCount > maxAllowed) {
    res.status(400).json({
      valid: false,
      status: 'guest_limit_exceeded',
      message: `Your invitation allows a maximum of ${maxAllowed} attendees.`,
      guest: guestPayload,
    });
    return;
  }

  if (!commitCheckIn) {
    res.json({
      valid: true,
      status: 'verified',
      message: 'Welcome! Your invitation is valid.',
      guest: guestPayload,
    });
    return;
  }

  const now = nowSql();
  const storedNotes = forceOverride
    ? `Staff override reason: ${overrideReason}${notes ? ` | ${notes}` : ''}`
    : notes;
  const outcome = await withTransaction(async () => {
    // Authoritative duplicate check inside the write transaction. The earlier
    // check is only for a friendly response; this one closes the race where
    // two staff members scan the same QR at the same instant.
    if (!forceOverride) {
      const duplicate = await queryOne<{ id: number }>(
        'SELECT id FROM check_ins WHERE event_id = ? AND (qr_code_id = ? OR invitation_id = ? OR guest_id = ?) LIMIT 1',
        [eventId, match.qr_code_id, match.invitation_id, match.guest_id],
      );
      if (duplicate) return { duplicate: true as const };
    }
    const inserted = await execute(
      `INSERT INTO check_ins (qr_code_id, invitation_id, event_id, guest_id, checked_in_by, attendees_checked_in, notes, is_override, checked_in_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        match.qr_code_id,
        match.invitation_id,
        eventId,
        match.guest_id,
        req.authUser!.id,
        attendeesCount,
        storedNotes,
        forceOverride ? 1 : 0,
        now,
      ],
    );

    await execute("UPDATE qr_codes SET status = 'used', updated_at = ? WHERE id = ?", [now, match.qr_code_id]);
    return { duplicate: false as const, insertedId: inserted.insertId };
  });

  if (outcome.duplicate) {
    await logActivity({
      userId: req.authUser!.id,
      organizationId: req.authUser!.organizationId,
      action: 'checkin.duplicate_blocked',
      entityType: 'invitation',
      entityId: match.invitation_id,
      details: { eventId, guestId: match.guest_id },
      ipAddress: req.ip,
    });
    return res.json({
      valid: true,
      status: 'already_checked_in',
      message: 'This invitation has already been used.',
      guest: guestPayload,
    });
  }
  const insertedId = outcome.insertedId;

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: forceOverride ? 'checkin.override' : 'checkin.verified',
    entityType: 'check_in',
    entityId: insertedId,
    details: {
      eventId,
      guestId: match.guest_id,
      attendeesCount,
      override: forceOverride,
      overrideReason: overrideReason || null,
    },
    ipAddress: req.ip,
  });

  await notifyEventStakeholders({
    eventId,
    organizationId: req.authUser!.organizationId,
    type: 'checkin_result',
    title: 'Guest checked in',
    message: `${[match.first_name, match.last_name].filter(Boolean).join(' ') || 'A guest'} was checked in (${attendeesCount} attendee(s))${forceOverride ? ` using an override: ${overrideReason}` : ''}.`,
    linkUrl: `/dashboard/checkin?eventId=${eventId}`,
    excludeUserId: req.authUser!.id,
  });

  res.status(201).json({
    valid: true,
    status: 'checked_in',
    message: 'Welcome! Your invitation is valid.',
    guest: guestPayload,
    checkIn: {
      id: insertedId,
      checkedInAt: now,
      attendeesCheckedIn: attendeesCount,
      isOverride: forceOverride,
      notes: storedNotes,
    },
  });
});

router.patch('/:checkinId', async (req, res) => {
  const checkinId = Number(req.params.checkinId);
  const schema = z.object({
    attendeesCount: z.number().int().min(1).max(50),
    notes: z.string().trim().min(2).max(255),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide corrected count and reason note.' });
    return;
  }

  const existing = await queryOne<any>(
    `SELECT ci.*, i.authorized_guest_count, g.accompanying_guests_allowed
     FROM check_ins ci
     INNER JOIN guests g ON g.id = ci.guest_id
     LEFT JOIN invitations i ON i.id = ci.invitation_id OR i.guest_id = g.id
     WHERE ci.id = ?`,
    [checkinId],
  );
  if (!existing) {
    res.status(404).json({ error: 'Check-in record not found.' });
    return;
  }
  if (!(await assertEventPermission(req, res, existing.event_id, 'checkin.scan'))) return;

  const maxAllowed = Math.max(1, Number(existing.authorized_guest_count || 1 + Number(existing.accompanying_guests_allowed || 0)));
  if (parsed.data.attendeesCount > maxAllowed) {
    res.status(400).json({ error: `Your invitation allows a maximum of ${maxAllowed} attendees.` });
    return;
  }

  const now = nowSql();
  const auditNote = `[Correction by ${req.authUser!.firstName} ${req.authUser!.lastName} at ${now}]: ${parsed.data.notes}`;
  await execute(
    'UPDATE check_ins SET attendees_checked_in = ?, notes = ?, is_override = 1, checked_in_by = ?, updated_at = ? WHERE id = ?',
    [parsed.data.attendeesCount, auditNote.slice(0, 255), req.authUser!.id, now, checkinId],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'checkin.corrected',
    entityType: 'check_in',
    entityId: checkinId,
    details: { previousCount: existing.attendees_checked_in, newCount: parsed.data.attendeesCount, notes: parsed.data.notes },
    ipAddress: req.ip,
  });

  res.json({ ok: true, attendeesCheckedIn: parsed.data.attendeesCount, notes: auditNote });
});

export default router;
