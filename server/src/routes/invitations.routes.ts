import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { generatePublicToken, generateQrToken } from '../utils/tokens.ts';
import { assertEventRsvpCapacity } from '../utils/rsvpCapacity.ts';
import { queueImmediateInvitationReminder } from '../services/reminderEngine.ts';

const router = Router();
router.use(requireAuth);

router.get('/event/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'guests.manage'))) return;

  const invitations = await query(
    `SELECT i.*, g.first_name, g.last_name, g.phone, g.email, g.family_name, g.accompanying_guests_allowed, g.reference_code,
      gg.name AS group_name,
      q.qr_token, q.status AS qr_status,
      r.id AS rsvp_id, r.response AS rsvp_response, r.attendee_count, r.accompanying_count, r.accompanying_names,
      r.dietary_preferences, r.message_to_organizer, r.guest_phone, r.responded_at
     FROM invitations i
     INNER JOIN guests g ON g.id = i.guest_id
     LEFT JOIN guest_groups gg ON gg.id = g.group_id
     LEFT JOIN qr_codes q ON q.invitation_id = i.id
     LEFT JOIN rsvps r ON r.invitation_id = i.id
     WHERE i.event_id = ?
     ORDER BY i.id DESC`,
    [eventId],
  );
  res.json({ invitations });
});

router.get('/event/:eventId/rsvp-dashboard', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'rsvps.manage'))) return;

  const event = await queryOne<any>('SELECT * FROM events WHERE id = ?', [eventId]);
  const rows = await query<any>(
    `SELECT i.id, i.event_id, i.guest_id, i.public_token, i.status AS invitation_status, i.authorized_guest_count,
      i.sent_at, i.opened_at, i.created_at,
      g.first_name, g.last_name, g.phone, g.email, g.family_name, g.accompanying_guests_allowed, g.reference_code,
      gg.name AS group_name,
      q.qr_token, q.status AS qr_status, q.is_active AS qr_is_active,
      r.id AS rsvp_id, r.response AS rsvp_response, r.attendee_count, r.accompanying_count, r.accompanying_names,
      r.dietary_preferences, r.message_to_organizer, r.guest_phone, r.responded_at,
      (SELECT ci.attendees_checked_in FROM check_ins ci WHERE ci.invitation_id = i.id OR ci.guest_id = g.id ORDER BY ci.checked_in_at DESC, ci.id DESC LIMIT 1) AS checked_in_count,
      (SELECT ci.checked_in_at FROM check_ins ci WHERE ci.invitation_id = i.id OR ci.guest_id = g.id ORDER BY ci.checked_in_at DESC, ci.id DESC LIMIT 1) AS checked_in_at,
      (SELECT COUNT(*) FROM rsvp_history rh WHERE rh.invitation_id = i.id) AS history_count
     FROM invitations i
     INNER JOIN guests g ON g.id = i.guest_id
     LEFT JOIN guest_groups gg ON gg.id = g.group_id
     LEFT JOIN qr_codes q ON q.invitation_id = i.id
     LEFT JOIN rsvps r ON r.invitation_id = i.id
     WHERE i.event_id = ?
     ORDER BY i.id DESC`,
    [eventId],
  );

  const accRows = await query<{ rsvp_id: number; full_name: string }>(
    `SELECT ag.rsvp_id, ag.full_name
     FROM accompanying_guests ag
     INNER JOIN rsvps r ON r.id = ag.rsvp_id
     WHERE r.event_id = ?
     ORDER BY ag.id ASC`,
    [eventId],
  );
  const accMap = new Map<number, string[]>();
  for (const row of accRows) {
    const list = accMap.get(row.rsvp_id) || [];
    list.push(row.full_name);
    accMap.set(row.rsvp_id, list);
  }

  const invitations = rows.map((row) => ({
    ...row,
    authorized_guest_count: Number(row.authorized_guest_count || 1 + Number(row.accompanying_guests_allowed || 0)),
    accompanying_guests: row.rsvp_id ? accMap.get(row.rsvp_id) || [] : [],
  }));

  let totalInvitedGuests = 0;
  let confirmedInvitations = 0;
  let confirmedAttendees = 0;
  let declinedInvitations = 0;
  let maybeResponses = 0;
  let pendingResponses = 0;
  let totalAccompanyingGuests = 0;
  let actualCheckedInAttendance = 0;

  for (const inv of invitations) {
    totalInvitedGuests += inv.authorized_guest_count;
    if (inv.rsvp_response === 'accepted') {
      confirmedInvitations += 1;
      const headcount = Number(inv.attendee_count || 1);
      confirmedAttendees += headcount;
      const acc = inv.accompanying_count != null ? Number(inv.accompanying_count) : Math.max(0, headcount - 1);
      totalAccompanyingGuests += acc;
    } else if (inv.rsvp_response === 'declined') {
      declinedInvitations += 1;
    } else if (inv.rsvp_response === 'maybe') {
      maybeResponses += 1;
    } else {
      pendingResponses += 1;
    }

    if (inv.checked_in_count != null) {
      actualCheckedInAttendance += Number(inv.checked_in_count || 0);
    }
  }

  res.json({
    event,
    metrics: {
      totalInvitations: invitations.length,
      totalInvitedGuests,
      confirmedInvitations,
      confirmedAttendees,
      declinedInvitations,
      maybeResponses,
      pendingResponses,
      totalAccompanyingGuests,
      expectedAttendance: confirmedAttendees,
      actualCheckedInAttendance,
    },
    invitations,
  });
});

router.get('/:invitationId/history', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const inv = await queryOne<{ id: number; event_id: number }>('SELECT id, event_id FROM invitations WHERE id = ?', [
    invitationId,
  ]);
  if (!inv) {
    res.status(404).json({ error: 'Invitation not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'rsvps.manage'))) return;

  const history = await query(
    'SELECT * FROM rsvp_history WHERE invitation_id = ? ORDER BY changed_at DESC, id DESC',
    [invitationId],
  );
  const checkins = await query(
    `SELECT ci.*, u.first_name AS staff_first_name, u.last_name AS staff_last_name
     FROM check_ins ci
     INNER JOIN users u ON u.id = ci.checked_in_by
     WHERE ci.invitation_id = ? OR ci.guest_id = (SELECT guest_id FROM invitations WHERE id = ?)
     ORDER BY ci.checked_in_at DESC, ci.id DESC`,
    [invitationId, invitationId],
  );

  res.json({ history, checkins });
});

router.patch('/:invitationId/capacity', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const schema = z.object({
    authorizedGuestCount: z.number().int().min(1).max(50),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Authorized guest capacity must be between 1 and 50.' });
    return;
  }

  const inv = await queryOne<{ id: number; event_id: number; guest_id: number; organization_id: number }>(
    'SELECT id, event_id, guest_id, organization_id FROM invitations WHERE id = ?',
    [invitationId],
  );
  if (!inv) {
    res.status(404).json({ error: 'Invitation not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'guests.manage'))) return;

  const count = parsed.data.authorizedGuestCount;
  const now = nowSql();

  await withTransaction(async () => {
    await execute('UPDATE invitations SET authorized_guest_count = ?, updated_at = ? WHERE id = ?', [
      count,
      now,
      invitationId,
    ]);
    await execute('UPDATE guests SET accompanying_guests_allowed = ?, updated_at = ? WHERE id = ?', [
      Math.max(0, count - 1),
      now,
      inv.guest_id,
    ]);
  });

  await logActivity({
    userId: req.authUser!.id,
    organizationId: inv.organization_id,
    action: 'invitation.capacity_updated',
    entityType: 'invitation',
    entityId: invitationId,
    details: { authorizedGuestCount: count },
    ipAddress: req.ip,
  });

  res.json({ ok: true, authorizedGuestCount: count });
});

router.put('/:invitationId/manual-rsvp', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const schema = z.object({
    response: z.enum(['accepted', 'declined', 'maybe']),
    attendeeCount: z.number().int().min(1).max(50).default(1),
    accompanyingGuestNames: z.array(z.string().trim().max(150)).optional().default([]),
    notes: z.string().trim().max(255).optional().default('Updated manually by organizer'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid manual RSVP update.' });
    return;
  }

  const inv = await queryOne<any>(
    `SELECT i.id, i.event_id, i.guest_id, i.organization_id, i.authorized_guest_count,
            g.accompanying_guests_allowed, e.show_qr_after_confirmation, e.max_capacity
     FROM invitations i
     INNER JOIN guests g ON g.id = i.guest_id
     INNER JOIN events e ON e.id = i.event_id
     WHERE i.id = ?`,
    [invitationId],
  );
  if (!inv) {
    res.status(404).json({ error: 'Invitation not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'guests.manage'))) return;

  const maxAllowed = Number(inv.authorized_guest_count || 1 + Number(inv.accompanying_guests_allowed || 0));
  const effectiveCount = parsed.data.response === 'declined' ? 0 : parsed.data.attendeeCount;
  if (parsed.data.response !== 'declined' && effectiveCount > maxAllowed) {
    res.status(400).json({ error: `Invitation capacity allows a maximum of ${maxAllowed} attendee(s).` });
    return;
  }

  const accompanyingCount = parsed.data.response === 'declined' ? 0 : Math.max(0, effectiveCount - 1);
  const cleanNames = parsed.data.response === 'declined'
    ? []
    : parsed.data.accompanyingGuestNames.map((n) => n.trim()).filter(Boolean).slice(0, accompanyingCount);
  const accompanyingNamesText = cleanNames.join(', ');
  const now = nowSql();
  const changedBy = `${req.authUser!.firstName} ${req.authUser!.lastName} (${req.authUser!.email})`;

  await withTransaction(async () => {
    // Manual organizer overrides must respect the same event-wide capacity as
    // guest and website RSVPs. The current invitation is excluded on update.
    if (parsed.data.response === 'accepted') {
      await assertEventRsvpCapacity({
        eventId: inv.event_id,
        additionalAttendees: effectiveCount,
        maxCapacity: Number(inv.max_capacity ?? 500),
        excludeInvitationId: invitationId,
      });
    }
    const existing = await queryOne<{ id: number; response: string; attendee_count: number }>(
      'SELECT id, response, attendee_count FROM rsvps WHERE invitation_id = ?',
      [invitationId],
    );

    let rsvpId: number;
    if (existing) {
      rsvpId = existing.id;
      await execute(
        `UPDATE rsvps SET response = ?, attendee_count = ?, accompanying_count = ?, accompanying_names = ?, responded_at = ?, updated_at = ?
         WHERE id = ?`,
        [parsed.data.response, effectiveCount, accompanyingCount, accompanyingNamesText, now, now, rsvpId],
      );
    } else {
      const ins = await execute(
        `INSERT INTO rsvps (invitation_id, event_id, guest_id, response, attendee_count, accompanying_count, accompanying_names, responded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [invitationId, inv.event_id, inv.guest_id, parsed.data.response, effectiveCount, accompanyingCount, accompanyingNamesText, now],
      );
      rsvpId = ins.insertId;
    }

    await execute('DELETE FROM accompanying_guests WHERE rsvp_id = ?', [rsvpId]);
    for (const fullName of cleanNames) {
      await execute('INSERT INTO accompanying_guests (rsvp_id, full_name) VALUES (?, ?)', [rsvpId, fullName]);
    }

    await execute(
      'INSERT INTO rsvp_history (invitation_id, previous_response, new_response, previous_count, new_count, changed_by, notes, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        invitationId,
        existing?.response ?? null,
        parsed.data.response,
        existing?.attendee_count ?? null,
        effectiveCount,
        changedBy,
        parsed.data.notes,
        now,
      ],
    );

    await execute('UPDATE invitations SET status = ?, updated_at = ? WHERE id = ?', [
      parsed.data.response,
      now,
      invitationId,
    ]);

    const nextQrStatus = parsed.data.response === 'accepted'
      ? 'active'
      : inv.show_qr_after_confirmation
        ? 'inactive'
        : 'active';
    await execute("UPDATE qr_codes SET status = ?, updated_at = ? WHERE invitation_id = ? AND status != 'revoked'", [
      nextQrStatus,
      now,
      invitationId,
    ]);
  });

  await logActivity({
    userId: req.authUser!.id,
    organizationId: inv.organization_id,
    action: 'rsvp.manual_override',
    entityType: 'invitation',
    entityId: invitationId,
    details: { response: parsed.data.response, attendeeCount: effectiveCount },
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

router.post('/generate', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    guestIds: z.array(z.number().int().positive()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid generate payload' });
    return;
  }

  const { eventId, guestIds } = parsed.data;
  if (guestIds && guestIds.length > 1000) {
    res.status(400).json({ error: 'Select at most 1000 guests at a time.' });
    return;
  }
  if (!(await assertEventPermission(req, res, eventId, 'invitations.send'))) return;

  const eventRow = await queryOne<{ organization_id: number; show_qr_after_confirmation: number }>(
    'SELECT organization_id, show_qr_after_confirmation FROM events WHERE id = ?',
    [eventId],
  );
  if (!eventRow) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  let guestsToGenerate: Array<{ id: number; accompanying_guests_allowed: number }> = [];
  if (guestIds && guestIds.length > 0) {
    const placeholders = guestIds.map(() => '?').join(',');
    guestsToGenerate = await query<{ id: number; accompanying_guests_allowed: number }>(
      `SELECT id, accompanying_guests_allowed FROM guests WHERE event_id = ? AND id IN (${placeholders})`,
      [eventId, ...guestIds],
    );
  } else {
    guestsToGenerate = await query<{ id: number; accompanying_guests_allowed: number }>(
      `SELECT g.id, g.accompanying_guests_allowed FROM guests g
       LEFT JOIN invitations i ON i.guest_id = g.id
       WHERE g.event_id = ? AND i.id IS NULL`,
      [eventId],
    );
  }

  const initialQrStatus = eventRow.show_qr_after_confirmation ? 'inactive' : 'active';
  let generatedCount = 0;
  const generatedInvitationIds: number[] = [];

  await withTransaction(async () => {
    for (const g of guestsToGenerate) {
      const existing = await queryOne<{ id: number }>('SELECT id FROM invitations WHERE guest_id = ?', [g.id]);
      if (existing) continue;

      const authorizedCount = Math.max(1, 1 + Number(g.accompanying_guests_allowed || 0));
      const publicToken = generatePublicToken('inv');
      const invRes = await execute(
        `INSERT INTO invitations (organization_id, event_id, guest_id, public_token, status, authorized_guest_count)
         VALUES (?, ?, ?, ?, 'generated', ?)`,
        [eventRow.organization_id, eventId, g.id, publicToken, authorizedCount],
      );

      const qrToken = generateQrToken();
      await execute(
        `INSERT INTO qr_codes (invitation_id, event_id, guest_id, qr_token, is_active, status)
         VALUES (?, ?, ?, ?, 1, ?)`,
        [invRes.insertId, eventId, g.id, qrToken, initialQrStatus],
      );
      generatedInvitationIds.push(Number(invRes.insertId));
      generatedCount++;
    }
  });

  // Queue the real "invitation delivered" reminder. Idempotency keys make a
  // repeated generate call harmless even if the worker is already processing.
  for (const invitationId of generatedInvitationIds) {
    await queueImmediateInvitationReminder(invitationId);
  }

  await logActivity({
    userId: req.authUser!.id,
    organizationId: eventRow.organization_id,
    action: 'invitations.generated',
    entityType: 'event',
    entityId: eventId,
    details: { count: generatedCount },
    ipAddress: req.ip,
  });

  res.status(201).json({ ok: true, generatedCount });
});

router.post('/:invitationId/regenerate', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const inv = await queryOne<{ id: number; event_id: number; guest_id: number; organization_id: number }>(
    'SELECT id, event_id, guest_id, organization_id FROM invitations WHERE id = ?',
    [invitationId],
  );
  if (!inv) {
    res.status(404).json({ error: 'Invitation not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'invitations.send'))) return;

  const eventRow = await queryOne<{ show_qr_after_confirmation: number }>(
    'SELECT show_qr_after_confirmation FROM events WHERE id = ?',
    [inv.event_id],
  );
  const rsvpRow = await queryOne<{ response: string }>('SELECT response FROM rsvps WHERE invitation_id = ?', [
    invitationId,
  ]);
  // A regenerated link has not been sent or opened yet, but an RSVP already
  // given by the guest is still real and must not be erased.
  const nextInvitationStatus = rsvpRow?.response || 'generated';
  const nextQrStatus =
    rsvpRow?.response === 'accepted' || !eventRow?.show_qr_after_confirmation ? 'active' : 'inactive';

  const newPublicToken = generatePublicToken('inv');
  const newQrToken = generateQrToken();
  const now = nowSql();

  await withTransaction(async () => {
    await execute(
      `UPDATE invitations
       SET public_token = ?, status = ?, sent_at = NULL, opened_at = NULL, updated_at = ?
       WHERE id = ?`,
      [newPublicToken, nextInvitationStatus, now, invitationId],
    );
    await execute('UPDATE qr_codes SET qr_token = ?, status = ?, updated_at = ? WHERE invitation_id = ?', [
      newQrToken,
      nextQrStatus,
      now,
      invitationId,
    ]);
  });

  await logActivity({
    userId: req.authUser!.id,
    organizationId: inv.organization_id,
    action: 'invitation.regenerated',
    entityType: 'invitation',
    entityId: invitationId,
    details: { status: nextInvitationStatus, qrStatus: nextQrStatus },
    ipAddress: req.ip,
  });

  res.json({
    ok: true,
    publicToken: newPublicToken,
    qrToken: newQrToken,
    status: nextInvitationStatus,
    qrStatus: nextQrStatus,
  });
});

router.get('/:invitationId/qr', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const inv = await queryOne<{ event_id: number; qr_token: string }>(
    `SELECT i.event_id, q.qr_token
     FROM invitations i
     INNER JOIN qr_codes q ON q.invitation_id = i.id
     WHERE i.id = ?`,
    [invitationId],
  );
  if (!inv) {
    res.status(404).json({ error: 'QR code not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'checkin.scan'))) return;

  const dataUrl = await QRCode.toDataURL(inv.qr_token, {
    width: 300,
    margin: 2,
    color: { dark: '#172554', light: '#FFFFFF' },
  });
  res.json({ qrToken: inv.qr_token, dataUrl });
});

router.post('/:invitationId/share-log', async (req, res) => {
  const invitationId = Number(req.params.invitationId);
  const schema = z.object({
    channel: z.enum(['whatsapp_link', 'email', 'sms', 'copy_link', 'download']),
    recipient: z.string().trim().max(190).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid delivery log data' });
    return;
  }

  const inv = await queryOne<{ id: number; event_id: number; status: string }>(
    'SELECT id, event_id, status FROM invitations WHERE id = ?',
    [invitationId],
  );
  if (!inv) {
    res.status(404).json({ error: 'Invitation not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, inv.event_id, 'invitations.send'))) return;

  // Copying a link or opening WhatsApp/mailto only prepares a message. There is
  // no provider confirmation here, so we must not claim it was sent/delivered.
  const deliveryStatus = 'prepared';
  await execute(
    'INSERT INTO invitation_deliveries (invitation_id, channel, recipient, status) VALUES (?, ?, ?, ?)',
    [invitationId, parsed.data.channel, parsed.data.recipient, deliveryStatus],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'invitation.share_prepared',
    entityType: 'invitation',
    entityId: invitationId,
    details: { channel: parsed.data.channel },
    ipAddress: req.ip,
  });

  res.json({
    ok: true,
    deliveryStatus,
    message: 'Share prepared. Delivery is confirmed only when the guest opens the invitation.',
  });
});

export default router;
