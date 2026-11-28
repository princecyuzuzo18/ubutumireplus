import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import {
  assertEventPermission,
  getReadableEventIds,
  idInClause,
  requireAuth,
  requirePermission,
} from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { notifyEventStakeholders } from '../utils/notifications.ts';
import { getStructuredCategories } from '../utils/categoryQueries.ts';
import { syncCategoryTranslation } from '../utils/categoryTranslations.ts';
import { activeSubscription } from '../utils/subscription.ts';
import { slugify } from '../utils/tokens.ts';

const router = Router();

const eventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  categoryId: z.number().int().positive().nullable().optional(),
  subcategoryId: z.number().int().positive().nullable().optional(),
  categoryDetails: z.record(z.string(), z.string().max(500)).optional().default({}),
  description: z.string().trim().max(4000).optional().default(''),
  organizerName: z.string().trim().min(2).max(190),
  mainImageUrl: z.string().trim().max(500).optional().nullable(),
  eventDate: z.string().trim().min(8).max(20),
  startTime: z.string().trim().min(3).max(20),
  endTime: z.string().trim().max(20).optional().default(''),
  timezone: z.string().trim().default('Africa/Kigali'),
  venueName: z.string().trim().min(2).max(200),
  fullAddress: z.string().trim().max(350).optional().default(''),
  googleMapsUrl: z.string().trim().max(500).optional().default(''),
  contactName: z.string().trim().max(150).optional().default(''),
  contactPhone: z.string().trim().max(40).optional().default(''),
  contactEmail: z.string().trim().max(190).optional().default(''),
  eventWebsite: z.string().trim().max(300).optional().default(''),
  dressCode: z.string().trim().max(150).optional().default(''),
  additionalInstructions: z.string().trim().max(2000).optional().default(''),
  privacy: z.enum(['public', 'invite_only', 'private']).default('invite_only'),
  rsvpDeadline: z.string().trim().optional().nullable(),
  maxCapacity: z.number().int().min(1).max(100000).default(300),
  allowMaybeRsvp: z.boolean().default(true),
  contributionsEnabled: z.boolean().default(false),
  contributionTargetRwf: z.number().int().min(0).default(0),
  contributionInstructions: z.string().trim().max(1000).optional().default(''),
  // §9 Organizer Invitation & RSVP Settings
  rsvpEnabled: z.boolean().default(true),
  defaultMaxAttendees: z.number().int().min(1).max(50).default(2),
  allowAccompanyingGuests: z.boolean().default(true),
  requireAccompanyingNames: z.boolean().default(false),
  requireRsvpPhone: z.boolean().default(false),
  allowRsvpUpdates: z.boolean().default(true),
  showQrAfterConfirmation: z.boolean().default(true),
  enableCheckin: z.boolean().default(true),
  enableDownloadableInvitation: z.boolean().default(true),
  enableProgramme: z.boolean().default(true),
  enableGallery: z.boolean().default(true),
  enableCountdown: z.boolean().default(true),
  enableDirections: z.boolean().default(true),
  galleryUrls: z.array(z.string().trim().max(500)).max(24).optional().default([]),
}).refine(
  (d) => !d.rsvpDeadline || /^\d{4}-\d{2}-\d{2}$/.test(d.rsvpDeadline),
  { message: 'RSVP deadline must use YYYY-MM-DD format.', path: ['rsvpDeadline'] },
).refine(
  (d) => !d.rsvpDeadline || !/^\d{4}-\d{2}-\d{2}$/.test(d.eventDate) || d.rsvpDeadline <= d.eventDate,
  { message: 'RSVP deadline cannot be after the event date.', path: ['rsvpDeadline'] },
);

const EVENT_TRANSITIONS: Record<string, string[]> = {
  draft: ['published', 'archived'],
  published: ['draft', 'archived', 'completed'],
  archived: ['draft'],
  completed: ['archived'],
};

router.use(requireAuth);

async function assertEventLimit(orgId: number, res: any): Promise<boolean> {
  const sub = await activeSubscription<{ event_limit: number; plan_name: string }>(orgId);
  if (!sub) return true;
  const count = await queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM events WHERE organization_id = ? AND status != 'archived'",
    [orgId],
  );
  if (Number(count?.cnt || 0) < Number(sub.event_limit)) return true;
  res.status(403).json({
    error: `Your ${sub.plan_name} plan allows up to ${sub.event_limit} active events. Upgrade your subscription to create more.`,
  });
  return false;
}

async function validateEventCategorySelection(params: {
  categoryId: number | null | undefined;
  subcategoryId: number | null | undefined;
  organizationId: number;
  existingCategoryId?: number | null;
  existingSubcategoryId?: number | null;
}): Promise<{
  ok: boolean;
  statusCode?: number;
  error?: string;
  resolvedCategoryId: number | null;
  resolvedSubcategoryId: number | null;
}> {
  let resolvedCategoryId = params.categoryId ?? null;
  const resolvedSubcategoryId = params.subcategoryId ?? null;

  if (resolvedSubcategoryId !== null) {
    const sub = await queryOne<{ id: number; category_id: number; is_active: number }>(
      'SELECT id, category_id, is_active FROM event_subcategories WHERE id = ?',
      [resolvedSubcategoryId],
    );
    if (!sub) {
      return { ok: false, statusCode: 400, error: 'Selected event subcategory does not exist.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
    if (!sub.is_active && params.existingSubcategoryId !== sub.id) {
      return { ok: false, statusCode: 400, error: 'Selected event subcategory is currently inactive.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
    if (resolvedCategoryId !== null && Number(sub.category_id) !== Number(resolvedCategoryId)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'Selected subcategory does not belong to the chosen event category.',
        resolvedCategoryId: null,
        resolvedSubcategoryId: null,
      };
    }
    if (resolvedCategoryId === null) {
      resolvedCategoryId = Number(sub.category_id);
    }
  }

  if (resolvedCategoryId !== null) {
    const cat = await queryOne<{
      id: number;
      is_active: number;
      is_custom: number;
      created_by_organization_id: number | null;
      review_status: string;
    }>(
      'SELECT id, is_active, is_custom, created_by_organization_id, review_status FROM event_categories WHERE id = ?',
      [resolvedCategoryId],
    );
    if (!cat) {
      return { ok: false, statusCode: 400, error: 'Selected event category does not exist.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
    const isUnchangedOnExistingEvent = params.existingCategoryId === cat.id;
    if (!cat.is_active && !isUnchangedOnExistingEvent) {
      return { ok: false, statusCode: 400, error: 'Selected event category is currently inactive.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
    if (cat.review_status === 'rejected' && !isUnchangedOnExistingEvent) {
      return { ok: false, statusCode: 400, error: 'Selected custom category was not approved.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
    if (
      cat.is_custom === 1 &&
      cat.review_status === 'pending' &&
      cat.created_by_organization_id !== params.organizationId &&
      !isUnchangedOnExistingEvent
    ) {
      return { ok: false, statusCode: 403, error: 'This pending custom category belongs to another organization.', resolvedCategoryId: null, resolvedSubcategoryId: null };
    }
  }

  return { ok: true, resolvedCategoryId, resolvedSubcategoryId };
}

router.get('/categories', async (req, res) => {
  const { q = '' } = req.query as Record<string, string>;
  const categories = await getStructuredCategories({
    organizationId: req.authUser?.organizationId ?? null,
    search: q,
  });
  res.json({ categories });
});

router.post('/custom-category', async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.status(400).json({ error: 'No active organization found.' });
    return;
  }

  const schema = z.object({
    nameEn: z.string().trim().min(2).max(150),
    nameRw: z.string().trim().max(150).optional().default(''),
    descriptionEn: z.string().trim().max(600).optional().default(''),
    descriptionRw: z.string().trim().max(600).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid custom category data.' });
    return;
  }

  const nameEn = parsed.data.nameEn;
  const nameRw = parsed.data.nameRw.trim() || nameEn;
  const descEn = parsed.data.descriptionEn.trim() || `Custom ceremony or event category created for ${nameEn}.`;
  const descRw = parsed.data.descriptionRw.trim() || `Icyiciro cyihariye cy’igikorwa: ${nameRw}.`;
  const slug = `custom-${slugify(nameEn)}-${Date.now().toString(36)}`;

  const catId = await withTransaction(async () => {
    const ins = await execute(
      `INSERT INTO event_categories
        (slug, name_en, name_rw, description_en, description_rw, icon_name, is_custom, created_by_organization_id, review_status, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, 'Sparkles', 1, ?, 'pending', 1, 99)`,
      [slug, nameEn, nameRw, descEn, descRw, orgId],
    );
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: ins.insertId,
      languageCode: 'en',
      name: nameEn,
      description: descEn,
    });
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: ins.insertId,
      languageCode: 'rw',
      name: nameRw,
      description: descRw,
    });
    return ins.insertId;
  });

  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: 'event.custom_category_proposed',
    entityType: 'event_category',
    entityId: catId,
    details: { nameEn, nameRw },
    ipAddress: req.ip,
  });

  const categories = await getStructuredCategories({ organizationId: orgId });
  const created = categories.find((c) => c.id === catId) || (await queryOne('SELECT * FROM event_categories WHERE id = ?', [catId]));
  res.status(201).json({ category: created });
});

router.get('/', async (req, res) => {
  const orgId = req.authUser?.organizationId ?? undefined;
  const readable = await getReadableEventIds(req.authUser!, orgId);
  if (readable.length === 0) {
    res.json({ events: [] });
    return;
  }
  const scope = idInClause('e.id', readable);

  const { status = 'all' } = req.query as Record<string, string>;
  let sql = `
    SELECT e.*,
      c.name_en AS category_name_en, c.name_rw AS category_name_rw,
      sc.name_en AS subcategory_name_en, sc.name_rw AS subcategory_name_rw,
      (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id) AS guest_count,
      (SELECT COUNT(*) FROM invitations inv WHERE inv.event_id = e.id) AS invitation_count,
      (SELECT COUNT(*) FROM rsvps r WHERE r.event_id = e.id AND r.response = 'accepted') AS accepted_count,
      (SELECT COUNT(*) FROM check_ins ci WHERE ci.event_id = e.id) AS checkin_count
    FROM events e
    LEFT JOIN event_categories c ON c.id = e.category_id
    LEFT JOIN event_subcategories sc ON sc.id = e.subcategory_id
    WHERE ${scope.sql}
  `;
  const params: unknown[] = [...scope.params];

  const today = new Date().toISOString().slice(0, 10);
  if (status === 'draft' || status === 'archived' || status === 'completed') {
    sql += ' AND e.status = ?';
    params.push(status);
  } else if (status === 'upcoming') {
    sql += " AND e.status = 'published' AND e.event_date > ?";
    params.push(today);
  } else if (status === 'ongoing') {
    sql += " AND e.status = 'published' AND e.event_date = ?";
    params.push(today);
  }

  sql += ' ORDER BY e.event_date ASC, e.id DESC';
  const events = await query(sql, params);
  res.json({ events });
});

router.post('/', requirePermission('events.create'), async (req, res) => {
  const orgId = req.authUser?.organizationId;
  if (!orgId) {
    res.status(400).json({ error: 'No active organization found.' });
    return;
  }

  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event data.' });
    return;
  }

  // Enforce active subscription event limit
  if (!(await assertEventLimit(orgId, res))) return;

  const d = parsed.data;
  const catCheck = await validateEventCategorySelection({
    categoryId: d.categoryId ?? null,
    subcategoryId: d.subcategoryId ?? null,
    organizationId: orgId,
  });
  if (!catCheck.ok) {
    res.status(catCheck.statusCode || 400).json({ error: catCheck.error });
    return;
  }

  const slug = `${slugify(d.title)}-${Date.now().toString(36)}`;
  const result = await execute(
    `INSERT INTO events (
      organization_id, created_by, category_id, subcategory_id, title, slug, description, organizer_name, main_image_url,
      event_date, start_time, end_time, timezone, venue_name, full_address, google_maps_url,
      contact_name, contact_phone, contact_email, event_website, dress_code, additional_instructions,
      category_details_json, privacy, status, rsvp_deadline, max_capacity, allow_maybe_rsvp,
      contributions_enabled, contribution_target_rwf, contribution_instructions,
      rsvp_enabled, default_max_attendees, allow_accompanying_guests, require_accompanying_names,
      require_rsvp_phone, allow_rsvp_updates, show_qr_after_confirmation, enable_checkin,
      enable_downloadable_invitation, enable_programme, enable_gallery, enable_countdown, enable_directions,
      gallery_urls_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      orgId,
      req.authUser!.id,
      catCheck.resolvedCategoryId,
      catCheck.resolvedSubcategoryId,
      d.title,
      slug,
      d.description,
      d.organizerName,
      d.mainImageUrl ?? null,
      d.eventDate,
      d.startTime,
      d.endTime,
      d.timezone,
      d.venueName,
      d.fullAddress,
      d.googleMapsUrl,
      d.contactName,
      d.contactPhone,
      d.contactEmail,
      d.eventWebsite,
      d.dressCode,
      d.additionalInstructions,
      JSON.stringify(d.categoryDetails || {}),
      d.privacy,
      d.rsvpDeadline || null,
      d.maxCapacity,
      d.allowMaybeRsvp ? 1 : 0,
      d.contributionsEnabled ? 1 : 0,
      d.contributionTargetRwf,
      d.contributionInstructions,
      d.rsvpEnabled ? 1 : 0,
      d.defaultMaxAttendees,
      d.allowAccompanyingGuests ? 1 : 0,
      d.requireAccompanyingNames ? 1 : 0,
      d.requireRsvpPhone ? 1 : 0,
      d.allowRsvpUpdates ? 1 : 0,
      d.showQrAfterConfirmation ? 1 : 0,
      d.enableCheckin ? 1 : 0,
      d.enableDownloadableInvitation ? 1 : 0,
      d.enableProgramme ? 1 : 0,
      d.enableGallery ? 1 : 0,
      d.enableCountdown ? 1 : 0,
      d.enableDirections ? 1 : 0,
      JSON.stringify(d.galleryUrls || []),
    ],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: 'event.created',
    entityType: 'event',
    entityId: result.insertId,
    details: { title: d.title, categoryId: catCheck.resolvedCategoryId, subcategoryId: catCheck.resolvedSubcategoryId },
    ipAddress: req.ip,
  });

  const created = await queryOne(
    `SELECT e.*, c.name_en AS category_name_en, c.name_rw AS category_name_rw,
            sc.name_en AS subcategory_name_en, sc.name_rw AS subcategory_name_rw
     FROM events e
     LEFT JOIN event_categories c ON c.id = e.category_id
     LEFT JOIN event_subcategories sc ON sc.id = e.subcategory_id
     WHERE e.id = ?`,
    [result.insertId],
  );
  res.status(201).json({ event: created });
});

router.get('/:id', async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId))) return;

  const event = await queryOne(
    `SELECT e.*, c.name_en AS category_name_en, c.name_rw AS category_name_rw,
            sc.name_en AS subcategory_name_en, sc.name_rw AS subcategory_name_rw
     FROM events e
     LEFT JOIN event_categories c ON c.id = e.category_id
     LEFT JOIN event_subcategories sc ON sc.id = e.subcategory_id
     WHERE e.id = ?`,
    [eventId],
  );
  const schedules = await query(
    'SELECT * FROM event_schedules WHERE event_id = ? ORDER BY sort_order ASC, start_time ASC',
    [eventId],
  );
  res.json({ event, schedules });
});

router.put('/:id', async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const existing = await queryOne<{ organization_id: number; category_id: number | null; subcategory_id: number | null }>(
    'SELECT organization_id, category_id, subcategory_id FROM events WHERE id = ?',
    [eventId],
  );
  if (!existing) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }

  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event data.' });
    return;
  }
  const d = parsed.data;
  const catCheck = await validateEventCategorySelection({
    categoryId: d.categoryId ?? null,
    subcategoryId: d.subcategoryId ?? null,
    organizationId: existing.organization_id,
    existingCategoryId: existing.category_id,
    existingSubcategoryId: existing.subcategory_id,
  });
  if (!catCheck.ok) {
    res.status(catCheck.statusCode || 400).json({ error: catCheck.error });
    return;
  }

  await execute(
    `UPDATE events SET
      category_id = ?, subcategory_id = ?, title = ?, description = ?, organizer_name = ?, main_image_url = ?,
      event_date = ?, start_time = ?, end_time = ?, timezone = ?, venue_name = ?, full_address = ?,
      google_maps_url = ?, contact_name = ?, contact_phone = ?, contact_email = ?, event_website = ?,
      dress_code = ?, additional_instructions = ?, category_details_json = ?, privacy = ?, rsvp_deadline = ?, max_capacity = ?,
      allow_maybe_rsvp = ?, contributions_enabled = ?, contribution_target_rwf = ?, contribution_instructions = ?,
      rsvp_enabled = ?, default_max_attendees = ?, allow_accompanying_guests = ?, require_accompanying_names = ?,
      require_rsvp_phone = ?, allow_rsvp_updates = ?, show_qr_after_confirmation = ?, enable_checkin = ?,
      enable_downloadable_invitation = ?, enable_programme = ?, enable_gallery = ?, enable_countdown = ?,
      enable_directions = ?, gallery_urls_json = ?, updated_at = ?
     WHERE id = ?`,
    [
      catCheck.resolvedCategoryId,
      catCheck.resolvedSubcategoryId,
      d.title,
      d.description,
      d.organizerName,
      d.mainImageUrl ?? null,
      d.eventDate,
      d.startTime,
      d.endTime,
      d.timezone,
      d.venueName,
      d.fullAddress,
      d.googleMapsUrl,
      d.contactName,
      d.contactPhone,
      d.contactEmail,
      d.eventWebsite,
      d.dressCode,
      d.additionalInstructions,
      JSON.stringify(d.categoryDetails || {}),
      d.privacy,
      d.rsvpDeadline || null,
      d.maxCapacity,
      d.allowMaybeRsvp ? 1 : 0,
      d.contributionsEnabled ? 1 : 0,
      d.contributionTargetRwf,
      d.contributionInstructions,
      d.rsvpEnabled ? 1 : 0,
      d.defaultMaxAttendees,
      d.allowAccompanyingGuests ? 1 : 0,
      d.requireAccompanyingNames ? 1 : 0,
      d.requireRsvpPhone ? 1 : 0,
      d.allowRsvpUpdates ? 1 : 0,
      d.showQrAfterConfirmation ? 1 : 0,
      d.enableCheckin ? 1 : 0,
      d.enableDownloadableInvitation ? 1 : 0,
      d.enableProgramme ? 1 : 0,
      d.enableGallery ? 1 : 0,
      d.enableCountdown ? 1 : 0,
      d.enableDirections ? 1 : 0,
      JSON.stringify(d.galleryUrls || []),
      nowSql(),
      eventId,
    ],
  );

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'event.updated',
    entityType: 'event',
    entityId: eventId,
    ipAddress: req.ip,
  });

  await notifyEventStakeholders({
    eventId,
    organizationId: req.authUser!.organizationId,
    type: 'event_changed',
    title: 'Event details changed',
    message: `Details for an event you help manage were updated by ${req.authUser!.firstName} ${req.authUser!.lastName}.`,
    linkUrl: `/dashboard/events/${eventId}/edit`,
    excludeUserId: req.authUser!.id,
  });

  const updated = await queryOne(
    `SELECT e.*, c.name_en AS category_name_en, c.name_rw AS category_name_rw,
            sc.name_en AS subcategory_name_en, sc.name_rw AS subcategory_name_rw
     FROM events e
     LEFT JOIN event_categories c ON c.id = e.category_id
     LEFT JOIN event_subcategories sc ON sc.id = e.subcategory_id
     WHERE e.id = ?`,
    [eventId],
  );
  res.json({ event: updated });
});

router.patch('/:id/status', async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const schema = z.object({ status: z.enum(['draft', 'published', 'archived', 'completed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }

  const current = await queryOne<{ status: string }>('SELECT status FROM events WHERE id = ?', [eventId]);
  if (!current) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  const next = parsed.data.status;
  if (current.status !== next && !(EVENT_TRANSITIONS[current.status] || []).includes(next)) {
    res.status(409).json({ error: `Cannot change status from ${current.status} to ${next}.` });
    return;
  }
  if (current.status === next) {
    res.json({ ok: true, status: next });
    return;
  }

  await execute('UPDATE events SET status = ?, updated_at = ? WHERE id = ?', [next, nowSql(), eventId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'event.status_changed',
    entityType: 'event',
    entityId: eventId,
    details: { from: current.status, to: next },
    ipAddress: req.ip,
  });

  await notifyEventStakeholders({
    eventId,
    organizationId: req.authUser!.organizationId,
    type: 'event_changed',
    title: 'Event status changed',
    message: `Event status changed from ${current.status} to ${next}.`,
    linkUrl: `/dashboard/events/${eventId}/edit`,
    excludeUserId: req.authUser!.id,
  });
  res.json({ ok: true, status: next });
});

router.post('/:id/duplicate', requirePermission('events.create'), async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId))) return;

  const src = await queryOne<any>('SELECT * FROM events WHERE id = ?', [eventId]);
  if (!src) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  if (!(await assertEventLimit(Number(src.organization_id), res))) return;

  const copyTitle = `${src.title} (Copy)`;
  const copySlug = `${slugify(copyTitle)}-${Date.now().toString(36)}`;
  const resInsert = await execute(
    `INSERT INTO events (
      organization_id, created_by, category_id, subcategory_id, title, slug, description, organizer_name, main_image_url,
      event_date, start_time, end_time, timezone, venue_name, full_address, google_maps_url,
      contact_name, contact_phone, contact_email, event_website, dress_code, additional_instructions, category_details_json,
      privacy, status, rsvp_deadline, max_capacity, allow_maybe_rsvp,
      contributions_enabled, contribution_target_rwf, contribution_instructions,
      rsvp_enabled, default_max_attendees, allow_accompanying_guests, require_accompanying_names,
      require_rsvp_phone, allow_rsvp_updates, show_qr_after_confirmation, enable_checkin,
      enable_downloadable_invitation, enable_programme, enable_gallery, enable_countdown, enable_directions,
      gallery_urls_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      src.organization_id,
      req.authUser!.id,
      src.category_id,
      src.subcategory_id ?? null,
      copyTitle,
      copySlug,
      src.description,
      src.organizer_name,
      src.main_image_url,
      src.event_date,
      src.start_time,
      src.end_time,
      src.timezone,
      src.venue_name,
      src.full_address,
      src.google_maps_url,
      src.contact_name,
      src.contact_phone,
      src.contact_email,
      src.event_website,
      src.dress_code,
      src.additional_instructions,
      src.category_details_json ?? null,
      src.privacy,
      src.rsvp_deadline,
      src.max_capacity,
      src.allow_maybe_rsvp,
      src.contributions_enabled,
      src.contribution_target_rwf,
      src.contribution_instructions,
      src.rsvp_enabled ?? 1,
      src.default_max_attendees ?? 2,
      src.allow_accompanying_guests ?? 1,
      src.require_accompanying_names ?? 0,
      src.require_rsvp_phone ?? 0,
      src.allow_rsvp_updates ?? 1,
      src.show_qr_after_confirmation ?? 1,
      src.enable_checkin ?? 1,
      src.enable_downloadable_invitation ?? 1,
      src.enable_programme ?? 1,
      src.enable_gallery ?? 1,
      src.enable_countdown ?? 1,
      src.enable_directions ?? 1,
      src.gallery_urls_json ?? null,
    ],
  );

  const schedules = await query<any>('SELECT * FROM event_schedules WHERE event_id = ?', [eventId]);
  for (const s of schedules) {
    await execute(
      'INSERT INTO event_schedules (event_id, title, description, start_time, end_time, location, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [resInsert.insertId, s.title, s.description, s.start_time, s.end_time, s.location, s.sort_order],
    );
  }

  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'event.duplicated',
    entityType: 'event',
    entityId: resInsert.insertId,
    details: { sourceEventId: eventId, title: copyTitle },
    ipAddress: req.ip,
  });

  const created = await queryOne('SELECT * FROM events WHERE id = ?', [resInsert.insertId]);
  res.status(201).json({ event: created });
});

router.delete('/:id', requirePermission('events.delete'), async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId))) return;

  await execute('DELETE FROM events WHERE id = ?', [eventId]);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'event.deleted',
    entityType: 'event',
    entityId: eventId,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

// Event Schedule Sessions
router.post('/:id/schedules', async (req, res) => {
  const eventId = Number(req.params.id);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const schema = z.object({
    title: z.string().trim().min(2).max(190),
    description: z.string().trim().max(500).optional().default(''),
    startTime: z.string().trim().min(2).max(20),
    endTime: z.string().trim().max(20).optional().default(''),
    location: z.string().trim().max(200).optional().default(''),
    sortOrder: z.number().int().default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid schedule item' });
    return;
  }

  const d = parsed.data;
  const r = await execute(
    'INSERT INTO event_schedules (event_id, title, description, start_time, end_time, location, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [eventId, d.title, d.description, d.startTime, d.endTime, d.location, d.sortOrder],
  );
  const item = await queryOne('SELECT * FROM event_schedules WHERE id = ?', [r.insertId]);
  res.status(201).json({ schedule: item });
});

router.patch('/:id/schedules/:scheduleId', async (req, res) => {
  const eventId = Number(req.params.id);
  const scheduleId = Number(req.params.scheduleId);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;

  const existing = await queryOne('SELECT id FROM event_schedules WHERE id = ? AND event_id = ?', [scheduleId, eventId]);
  if (!existing) {
    res.status(404).json({ error: 'Schedule item not found' });
    return;
  }
  const schema = z.object({
    title: z.string().trim().min(2).max(190).optional(),
    description: z.string().trim().max(500).optional(),
    startTime: z.string().trim().min(2).max(20).optional(),
    endTime: z.string().trim().max(20).optional(),
    location: z.string().trim().max(200).optional(),
    sortOrder: z.number().int().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid schedule item' });
    return;
  }
  const mapping: Record<string, string> = {
    title: 'title', description: 'description', startTime: 'start_time',
    endTime: 'end_time', location: 'location', sortOrder: 'sort_order',
  };
  const entries = Object.entries(parsed.data).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    res.status(400).json({ error: 'No schedule fields to update.' });
    return;
  }
  await execute(
    `UPDATE event_schedules SET ${entries.map(([key]) => `${mapping[key]} = ?`).join(', ')} WHERE id = ? AND event_id = ?`,
    [...entries.map(([, value]) => value), scheduleId, eventId],
  );
  res.json({ schedule: await queryOne('SELECT * FROM event_schedules WHERE id = ?', [scheduleId]) });
});

router.delete('/:id/schedules/:scheduleId', async (req, res) => {
  const eventId = Number(req.params.id);
  const scheduleId = Number(req.params.scheduleId);
  if (!(await assertEventPermission(req, res, eventId, 'events.edit'))) return;
  await execute('DELETE FROM event_schedules WHERE id = ? AND event_id = ?', [scheduleId, eventId]);
  res.json({ ok: true });
});

export default router;
