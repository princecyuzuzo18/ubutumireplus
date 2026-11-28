import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { generateReferenceCode } from '../utils/tokens.ts';
import { neutralizeSpreadsheetCell } from '../utils/spreadsheet.ts';
import { activeSubscription } from '../utils/subscription.ts';

const router = Router();
router.use(requireAuth);

/** Identity key used for duplicate detection: name plus phone, or email when no phone exists. */
function guestKey(firstName: string, lastName: string, phone: string, email: string): string {
  const contact = phone.trim() || email.trim().toLowerCase();
  return `${firstName.trim().toLowerCase()}|${lastName.trim().toLowerCase()}|${contact}`;
}

async function existingGuestKeys(eventId: number, excludeGuestId?: number): Promise<Set<string>> {
  const rows = await query<{ first_name: string; last_name: string; phone: string | null; email: string | null }>(
    `SELECT first_name, last_name, phone, email FROM guests
     WHERE event_id = ? ${excludeGuestId ? 'AND id <> ?' : ''}`,
    excludeGuestId ? [eventId, excludeGuestId] : [eventId],
  );
  return new Set(rows.map((g) => guestKey(g.first_name, g.last_name, g.phone || '', g.email || '')));
}

const guestSchema = z.object({
  eventId: z.number().int().positive(),
  groupId: z.number().int().positive().nullable().optional(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().email().max(190).optional().or(z.literal('')),
  familyName: z.string().trim().max(150).optional().default(''),
  accompanyingGuestsAllowed: z.number().int().min(0).max(49).optional(),
  specialNotes: z.string().trim().max(500).optional().default(''),
});

router.get('/event/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'guests.manage'))) return;

  const guests = await query(
    `SELECT g.*, gg.name AS group_name, gg.default_max_attendees AS group_default_max_attendees,
      i.id AS invitation_id, i.public_token, i.status AS invitation_status, i.authorized_guest_count, i.sent_at, i.opened_at,
      r.response AS rsvp_response, r.attendee_count, r.accompanying_count, r.dietary_preferences, r.message_to_organizer, r.responded_at,
      (SELECT COALESCE(MAX(ci.attendees_checked_in), 0) FROM check_ins ci WHERE ci.guest_id = g.id) AS checked_in_count
     FROM guests g
     LEFT JOIN guest_groups gg ON gg.id = g.group_id
     LEFT JOIN invitations i ON i.guest_id = g.id
     LEFT JOIN rsvps r ON r.guest_id = g.id
     WHERE g.event_id = ?
     ORDER BY g.id DESC`,
    [eventId],
  );
  const groups = await query(
    'SELECT * FROM guest_groups WHERE event_id = ? ORDER BY name ASC',
    [eventId],
  );
  res.json({ guests, groups });
});

router.post('/groups', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(255).optional().default(''),
    defaultMaxAttendees: z.number().int().min(1).max(50).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group data' });
    return;
  }
  if (!(await assertEventPermission(req, res, parsed.data.eventId, 'guests.manage'))) return;

  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM guest_groups WHERE event_id = ? AND LOWER(name) = ?',
    [parsed.data.eventId, parsed.data.name.toLowerCase()],
  );
  if (existing) {
    res.status(409).json({ error: 'A group with this name already exists for this event.' });
    return;
  }

  const r = await execute(
    'INSERT INTO guest_groups (organization_id, event_id, name, description, default_max_attendees) VALUES (?, ?, ?, ?, ?)',
    [
      req.authUser!.organizationId,
      parsed.data.eventId,
      parsed.data.name,
      parsed.data.description,
      parsed.data.defaultMaxAttendees ?? null,
    ],
  );
  const group = await queryOne('SELECT * FROM guest_groups WHERE id = ?', [r.insertId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guest_group.created',
    entityType: 'guest_group',
    entityId: String(r.insertId),
    details: { eventId: parsed.data.eventId, name: parsed.data.name },
    ipAddress: req.ip,
  });
  res.status(201).json({ group });
});

router.put('/groups/:groupId', async (req, res) => {
  const groupId = Number(req.params.groupId);
  const existing = await queryOne<{ event_id: number }>('SELECT event_id FROM guest_groups WHERE id = ?', [groupId]);
  if (!existing) {
    res.status(404).json({ error: 'Group not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, existing.event_id, 'guests.manage'))) return;

  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(255).optional().default(''),
    defaultMaxAttendees: z.number().int().min(1).max(50).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group data' });
    return;
  }

  const duplicate = await queryOne<{ id: number }>(
    'SELECT id FROM guest_groups WHERE event_id = ? AND LOWER(name) = ? AND id <> ?',
    [existing.event_id, parsed.data.name.toLowerCase(), groupId],
  );
  if (duplicate) {
    res.status(409).json({ error: 'A group with this name already exists for this event.' });
    return;
  }

  await execute(
    'UPDATE guest_groups SET name = ?, description = ?, default_max_attendees = ?, updated_at = ? WHERE id = ?',
    [parsed.data.name, parsed.data.description, parsed.data.defaultMaxAttendees ?? null, nowSql(), groupId],
  );
  const group = await queryOne('SELECT * FROM guest_groups WHERE id = ?', [groupId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guest_group.updated',
    entityType: 'guest_group',
    entityId: String(groupId),
    details: { eventId: existing.event_id, name: parsed.data.name },
    ipAddress: req.ip,
  });
  res.json({ group });
});

router.delete('/groups/:groupId', async (req, res) => {
  const groupId = Number(req.params.groupId);
  const group = await queryOne<{ event_id: number }>('SELECT event_id FROM guest_groups WHERE id = ?', [groupId]);
  if (!group) {
    res.status(404).json({ error: 'Group not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, group.event_id, 'guests.manage'))) return;
  await execute('DELETE FROM guest_groups WHERE id = ?', [groupId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guest_group.deleted',
    entityType: 'guest_group',
    entityId: String(groupId),
    details: { eventId: group.event_id },
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.post('/', async (req, res) => {
  const parsed = guestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid guest data' });
    return;
  }
  const d = parsed.data;
  if (!(await assertEventPermission(req, res, d.eventId, 'guests.manage'))) return;

  const eventRow = await queryOne<{ organization_id: number; max_capacity: number; default_max_attendees: number }>(
    'SELECT organization_id, max_capacity, default_max_attendees FROM events WHERE id = ?',
    [d.eventId],
  );
  if (!eventRow) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  if (d.groupId) {
    const group = await queryOne('SELECT id FROM guest_groups WHERE id = ? AND event_id = ?', [d.groupId, d.eventId]);
    if (!group) {
      res.status(400).json({ error: 'Selected group does not belong to this event.' });
      return;
    }
  }

  if ((await existingGuestKeys(d.eventId)).has(guestKey(d.firstName, d.lastName, d.phone, d.email || ''))) {
    res.status(409).json({ error: 'A guest with these details already exists for this event.' });
    return;
  }

  // Enforce subscription invitation/guest limit (expired plans do not count).
  const sub = await activeSubscription<{ invitation_limit: number; plan_name: string }>(eventRow.organization_id);
  const totalGuestsRow = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM guests WHERE organization_id = ?',
    [eventRow.organization_id],
  );
  if (sub && Number(totalGuestsRow?.cnt || 0) >= Number(sub.invitation_limit)) {
    res.status(403).json({
      error: `Your ${sub.plan_name} plan supports up to ${sub.invitation_limit} guests/invitations. Please upgrade your plan.`,
    });
    return;
  }

  // Resolve accompanying limit: explicit value -> group default_max_attendees - 1 -> event default_max_attendees - 1
  let accompanyingAllowed = d.accompanyingGuestsAllowed;
  if (accompanyingAllowed === undefined) {
    if (d.groupId) {
      const grp = await queryOne<{ default_max_attendees: number | null }>(
        'SELECT default_max_attendees FROM guest_groups WHERE id = ? AND event_id = ?',
        [d.groupId, d.eventId],
      );
      if (grp?.default_max_attendees) {
        accompanyingAllowed = Math.max(0, grp.default_max_attendees - 1);
      }
    }
    if (accompanyingAllowed === undefined) {
      accompanyingAllowed = Math.max(0, Number(eventRow.default_max_attendees || 1) - 1);
    }
  }

  const ref = generateReferenceCode('GST');
  const inserted = await execute(
    `INSERT INTO guests (organization_id, event_id, group_id, first_name, last_name, phone, email, family_name, accompanying_guests_allowed, special_notes, reference_code)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eventRow.organization_id,
      d.eventId,
      d.groupId ?? null,
      d.firstName,
      d.lastName,
      d.phone || null,
      d.email || null,
      d.familyName || null,
      accompanyingAllowed,
      d.specialNotes || null,
      ref,
    ],
  );

  const guest = await queryOne('SELECT * FROM guests WHERE id = ?', [inserted.insertId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: eventRow.organization_id,
    action: 'guest.created',
    entityType: 'guest',
    entityId: String(inserted.insertId),
    details: { eventId: d.eventId, groupId: d.groupId ?? null, name: `${d.firstName} ${d.lastName}` },
    ipAddress: req.ip,
  });
  res.status(201).json({ guest });
});

router.put('/:id', async (req, res) => {
  const guestId = Number(req.params.id);
  const existing = await queryOne<{ event_id: number; accompanying_guests_allowed: number }>(
    'SELECT event_id, accompanying_guests_allowed FROM guests WHERE id = ?',
    [guestId],
  );
  if (!existing) {
    res.status(404).json({ error: 'Guest not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, existing.event_id, 'guests.manage'))) return;

  const parsed = guestSchema.omit({ eventId: true }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid guest data' });
    return;
  }
  const d = parsed.data;
  const eventRow = await queryOne<{ id: number; default_max_attendees: number }>(
    'SELECT id, default_max_attendees FROM events WHERE id = ?',
    [existing.event_id],
  );
  if (!eventRow) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  if (d.groupId) {
    const group = await queryOne('SELECT id FROM guest_groups WHERE id = ? AND event_id = ?', [d.groupId, existing.event_id]);
    if (!group) {
      res.status(400).json({ error: 'Selected group does not belong to this event.' });
      return;
    }
  }
  if ((await existingGuestKeys(existing.event_id, guestId)).has(guestKey(d.firstName, d.lastName, d.phone, d.email || ''))) {
    res.status(409).json({ error: 'Another guest with these details already exists for this event.' });
    return;
  }

  // Re-resolve the limit when a group changes unless the organizer supplied an explicit value.
  let nextAccompanying = d.accompanyingGuestsAllowed;
  if (nextAccompanying === undefined) {
    if (d.groupId) {
      const grp = await queryOne<{ default_max_attendees: number | null }>(
        'SELECT default_max_attendees FROM guest_groups WHERE id = ? AND event_id = ?',
        [d.groupId, existing.event_id],
      );
      if (grp?.default_max_attendees) nextAccompanying = Math.max(0, grp.default_max_attendees - 1);
    }
    if (nextAccompanying === undefined) {
      nextAccompanying = Math.max(0, Number(eventRow.default_max_attendees || 1) - 1);
    }
  }

  await withTransaction(async () => {
    await execute(
      `UPDATE guests SET group_id = ?, first_name = ?, last_name = ?, phone = ?, email = ?, family_name = ?, accompanying_guests_allowed = ?, special_notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        d.groupId ?? null,
        d.firstName,
        d.lastName,
        d.phone || null,
        d.email || null,
        d.familyName || null,
        nextAccompanying,
        d.specialNotes || null,
        nowSql(),
        guestId,
      ],
    );
    await execute(
      'UPDATE invitations SET authorized_guest_count = ?, updated_at = ? WHERE guest_id = ?',
      [1 + Number(nextAccompanying || 0), nowSql(), guestId],
    );
  });

  const updated = await queryOne('SELECT * FROM guests WHERE id = ?', [guestId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guest.updated',
    entityType: 'guest',
    entityId: String(guestId),
    details: { eventId: existing.event_id, name: `${d.firstName} ${d.lastName}`, groupId: d.groupId ?? null },
    ipAddress: req.ip,
  });
  res.json({ guest: updated });
});

router.delete('/:id', async (req, res) => {
  const guestId = Number(req.params.id);
  const existing = await queryOne<{ event_id: number; first_name: string; last_name: string }>(
    'SELECT event_id, first_name, last_name FROM guests WHERE id = ?',
    [guestId],
  );
  if (!existing) {
    res.status(404).json({ error: 'Guest not found' });
    return;
  }
  if (!(await assertEventPermission(req, res, existing.event_id, 'guests.manage'))) return;
  await execute('DELETE FROM guests WHERE id = ?', [guestId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guest.deleted',
    entityType: 'guest',
    entityId: String(guestId),
    details: { eventId: existing.event_id, name: `${existing.first_name} ${existing.last_name}` },
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.post('/bulk-delete', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    guestIds: z.array(z.number().int().positive()).min(1).max(1000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bulk delete payload' });
    return;
  }
  if (!(await assertEventPermission(req, res, parsed.data.eventId, 'guests.manage'))) return;

  const placeholders = parsed.data.guestIds.map(() => '?').join(',');
  await execute(`DELETE FROM guests WHERE event_id = ? AND id IN (${placeholders})`, [
    parsed.data.eventId,
    ...parsed.data.guestIds,
  ]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'guests.bulk_deleted',
    entityType: 'event',
    entityId: String(parsed.data.eventId),
    details: { count: parsed.data.guestIds.length },
    ipAddress: req.ip,
  });
  res.json({ ok: true, deleted: parsed.data.guestIds.length });
});

router.post('/import/preview', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    rows: z.array(z.record(z.string(), z.unknown())).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid import payload' });
    return;
  }
  if (!(await assertEventPermission(req, res, parsed.data.eventId, 'guests.manage'))) return;

  const existingGuests = await query<{ first_name: string; last_name: string; phone: string | null; email: string | null }>(
    'SELECT first_name, last_name, phone, email FROM guests WHERE event_id = ?',
    [parsed.data.eventId],
  );
  const existingKeys = new Set(
    existingGuests.map((g) => guestKey(g.first_name, g.last_name, g.phone || '', g.email || '')),
  );
  const seenInBatch = new Set<string>();

  const previewRows = parsed.data.rows.map((raw, idx) => {
    const firstName = neutralizeSpreadsheetCell(raw.first_name ?? raw.firstName ?? raw['First Name'] ?? '').trim();
    const lastName = neutralizeSpreadsheetCell(raw.last_name ?? raw.lastName ?? raw['Last Name'] ?? '').trim();
    const phone = neutralizeSpreadsheetCell(raw.phone ?? raw.Phone ?? raw['Phone Number'] ?? '').trim();
    const email = neutralizeSpreadsheetCell(raw.email ?? raw.Email ?? '').trim();
    const groupName = neutralizeSpreadsheetCell(raw.group ?? raw.groupName ?? raw['Guest Group'] ?? '').trim();
    const familyName = neutralizeSpreadsheetCell(raw.family_name ?? raw.familyName ?? raw['Family Name'] ?? '').trim();
    const accompanying = Number(raw.accompanying_guests ?? raw.accompanying ?? raw['Accompanying Guests'] ?? 0) || 0;
    const notes = neutralizeSpreadsheetCell(raw.notes ?? raw.special_notes ?? raw['Special Notes'] ?? '').trim();

    const errors: string[] = [];
    if (!firstName) errors.push('Missing first name');
    if (!lastName) errors.push('Missing last name');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Invalid email');

    const key = guestKey(firstName, lastName, phone, email);
    const isDuplicate = Boolean(firstName && lastName && (existingKeys.has(key) || seenInBatch.has(key)));
    if (firstName && lastName) seenInBatch.add(key);

    return {
      rowNumber: idx + 1,
      firstName,
      lastName,
      phone,
      email,
      groupName,
      familyName,
      accompanyingGuestsAllowed: Math.max(0, Math.min(49, Math.floor(accompanying))),
      specialNotes: notes,
      isValid: errors.length === 0,
      isDuplicate,
      errors,
    };
  });

  res.json({
    total: previewRows.length,
    validCount: previewRows.filter((r) => r.isValid && !r.isDuplicate).length,
    invalidCount: previewRows.filter((r) => !r.isValid).length,
    duplicateCount: previewRows.filter((r) => r.isDuplicate).length,
    rows: previewRows,
  });
});

router.post('/import/confirm', async (req, res) => {
  const schema = z.object({
    eventId: z.number().int().positive(),
    rows: z
      .array(
        z.object({
          firstName: z.string().trim().min(1),
          lastName: z.string().trim().min(1),
          phone: z.string().trim().optional().default(''),
          email: z.string().trim().email().optional().or(z.literal('')).default(''),
          groupName: z.string().trim().optional().default(''),
          familyName: z.string().trim().optional().default(''),
          accompanyingGuestsAllowed: z.number().int().min(0).max(49).default(0),
          specialNotes: z.string().trim().optional().default(''),
        }),
      )
      .min(1)
      .max(2000),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid confirmed guest rows.' });
    return;
  }
  const eventId = parsed.data.eventId;
  if (!(await assertEventPermission(req, res, eventId, 'guests.manage'))) return;

  const eventRow = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [
    eventId,
  ]);
  if (!eventRow) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  // Apply the same neutralization as the preview before anything is stored.
  const rows = parsed.data.rows.map((row) => ({
    ...row,
    firstName: neutralizeSpreadsheetCell(row.firstName).trim(),
    lastName: neutralizeSpreadsheetCell(row.lastName).trim(),
    phone: neutralizeSpreadsheetCell(row.phone).trim(),
    email: neutralizeSpreadsheetCell(row.email).trim(),
    groupName: neutralizeSpreadsheetCell(row.groupName).trim(),
    familyName: neutralizeSpreadsheetCell(row.familyName).trim(),
    specialNotes: neutralizeSpreadsheetCell(row.specialNotes).trim(),
  }));

  // Re-validate at commit time so callers cannot bypass the preview checks.
  const sub = await activeSubscription<{ invitation_limit: number; plan_name: string }>(eventRow.organization_id);
  const totalGuestsRow = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM guests WHERE organization_id = ?',
    [eventRow.organization_id],
  );
  if (sub && Number(totalGuestsRow?.cnt || 0) + rows.length > Number(sub.invitation_limit)) {
    res.status(403).json({
      error: `Your ${sub.plan_name} plan supports up to ${sub.invitation_limit} guests/invitations. Please upgrade your plan.`,
    });
    return;
  }

  const knownKeys = await existingGuestKeys(eventId);
  const batchKeys = new Set<string>();
  for (const row of rows) {
    const key = guestKey(row.firstName, row.lastName, row.phone, row.email);
    if (knownKeys.has(key) || batchKeys.has(key)) {
      res.status(409).json({ error: `Duplicate guest in import: ${row.firstName} ${row.lastName}.` });
      return;
    }
    batchKeys.add(key);
  }

  let imported = 0;
  await withTransaction(async () => {
  for (const row of rows) {
    let groupId: number | null = null;
    if (row.groupName) {
      const grp = await queryOne<{ id: number }>(
        'SELECT id FROM guest_groups WHERE event_id = ? AND LOWER(name) = ?',
        [eventId, row.groupName.toLowerCase()],
      );
      if (grp) {
        groupId = grp.id;
      } else {
        const gRes = await execute(
          'INSERT INTO guest_groups (organization_id, event_id, name, default_max_attendees) VALUES (?, ?, ?, ?)',
          [eventRow.organization_id, eventId, row.groupName, 1 + row.accompanyingGuestsAllowed],
        );
        groupId = gRes.insertId;
      }
    }

    await execute(
      `INSERT INTO guests (organization_id, event_id, group_id, first_name, last_name, phone, email, family_name, accompanying_guests_allowed, special_notes, reference_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventRow.organization_id,
        eventId,
        groupId,
        row.firstName,
        row.lastName,
        row.phone || null,
        row.email || null,
        row.familyName || null,
        row.accompanyingGuestsAllowed,
        row.specialNotes || null,
        generateReferenceCode('GST'),
      ],
    );
    imported++;
  }
  });

  await logActivity({
    userId: req.authUser!.id,
    organizationId: eventRow.organization_id,
    action: 'guests.imported',
    entityType: 'event',
    entityId: eventId,
    details: { count: imported },
    ipAddress: req.ip,
  });

  res.status(201).json({ ok: true, imported });
});

export default router;
