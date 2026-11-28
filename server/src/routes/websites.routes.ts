import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import { assertEventPermission, requireAuth, userHasEventPermission } from '../middleware/rbac.ts';
import { createNotification, logActivity } from '../utils/audit.ts';
import { slugify } from '../utils/tokens.ts';

const router = Router();

export const WEBSITE_SECTION_KEYS = [
  'hero',
  'hosts',
  'countdown',
  'story',
  'venue',
  'programme',
  'gallery',
  'dressCode',
  'rsvp',
  'contact',
  'announcements',
  'gifts',
  'tickets',
] as const;

const DEFAULT_SECTIONS = Object.fromEntries(WEBSITE_SECTION_KEYS.map((key) => [key, true]));
const DEFAULT_THEME = { primary: '#172554', accent: '#D4AF37', background: '#FAF5E9' };

const programmeSchema = z.object({
  title: z.string().trim().min(1).max(180),
  startTime: z.string().trim().max(20).default(''),
  endTime: z.string().trim().max(20).default(''),
  description: z.string().trim().max(600).default(''),
  location: z.string().trim().max(180).default(''),
});

const websiteSchema = z.object({
  customTitle: z.string().trim().min(3).max(200),
  coverImageUrl: z.string().trim().max(500).optional().default(''),
  hostInfo: z.string().trim().max(1000).optional().default(''),
  description: z.string().trim().max(6000).optional().default(''),
  venueName: z.string().trim().max(200).optional().default(''),
  directionsText: z.string().trim().max(1500).optional().default(''),
  directionsUrl: z.string().trim().max(500).optional().default(''),
  programme: z.array(programmeSchema).max(60).optional().default([]),
  dressCode: z.string().trim().max(180).optional().default(''),
  contactName: z.string().trim().max(150).optional().default(''),
  contactPhone: z.string().trim().max(40).optional().default(''),
  contactEmail: z.string().trim().max(190).optional().default(''),
  sections: z.record(z.string(), z.boolean()).optional().default(DEFAULT_SECTIONS),
  theme: z.record(z.string(), z.string().max(40)).optional().default(DEFAULT_THEME),
});

function formatWebsite(row: any) {
  if (!row) return null;
  return {
    ...row,
    programme: safeJson(row.programme_json, []),
    sections: { ...DEFAULT_SECTIONS, ...safeJson(row.sections_json, {}) },
    theme: { ...DEFAULT_THEME, ...safeJson(row.theme_json, {}) },
    isPublished: Boolean(row.is_published),
  };
}

function safeJson(value: string | null | undefined, fallback: any) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

router.use(requireAuth);

async function loadWebsite(eventId: number) {
  return queryOne<any>('SELECT * FROM event_websites WHERE event_id = ?', [eventId]);
}

router.get('/:eventId/website', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const event = await queryOne<any>(
    'SELECT id, title, organizer_name, main_image_url, description, event_date, start_time, end_time, venue_name, full_address, google_maps_url, dress_code, contact_name, contact_phone, contact_email, status, privacy FROM events WHERE id = ?',
    [eventId],
  );
  const website = await loadWebsite(eventId);
  const announcements = await query(
    'SELECT * FROM event_announcements WHERE event_website_id = ? ORDER BY is_pinned DESC, published_at DESC, id DESC',
    [website?.id || 0],
  );
  // Website editors (photographers, decorators) do not automatically get guest
  // email addresses. Only staff with RSVP permission receive those rows.
  const canManageRsvps = await userHasEventPermission(req.authUser!, eventId, 'rsvps.manage');
  const rsvps = canManageRsvps
    ? await query(
        'SELECT id, guest_name, guest_email, attendee_count, response, created_at FROM event_website_rsvps WHERE event_id = ? ORDER BY id DESC LIMIT 100',
        [eventId],
      )
    : [];
  res.json({
    event,
    website: formatWebsite(website),
    defaults: {
      customTitle: event?.title || '',
      coverImageUrl: event?.main_image_url || '',
      hostInfo: event?.organizer_name || '',
      description: event?.description || '',
      venueName: event?.venue_name || '',
      directionsText: event?.full_address || '',
      directionsUrl: event?.google_maps_url || '',
      dressCode: event?.dress_code || '',
      contactName: event?.contact_name || '',
      contactPhone: event?.contact_phone || '',
      contactEmail: event?.contact_email || '',
    },
    announcements,
    rsvps,
  });
});

router.put('/:eventId/website', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const parsed = websiteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid website data.' });
    return;
  }
  const d = parsed.data;
  const orgId = req.authUser!.organizationId;
  if (!orgId) {
    res.status(400).json({ error: 'No active organization found.' });
    return;
  }

  const sections = { ...DEFAULT_SECTIONS };
  for (const key of WEBSITE_SECTION_KEYS) {
    if (typeof d.sections[key] === 'boolean') sections[key] = d.sections[key];
  }

  const existing = await loadWebsite(eventId);
  const slug = existing?.slug || `${slugify(d.customTitle)}-${Date.now().toString(36)}`;
  const values = [
    d.customTitle,
    d.coverImageUrl || null,
    d.hostInfo || null,
    d.description || null,
    d.venueName || null,
    d.directionsText || null,
    d.directionsUrl || null,
    JSON.stringify(d.programme),
    d.dressCode || null,
    d.contactName || null,
    d.contactPhone || null,
    d.contactEmail || null,
    JSON.stringify(sections),
    JSON.stringify(d.theme),
    nowSql(),
  ];

  let websiteId: number;
  if (existing) {
    await execute(
      `UPDATE event_websites SET custom_title = ?, cover_image_url = ?, host_info = ?, description = ?,
        venue_name = ?, directions_text = ?, directions_url = ?, programme_json = ?, dress_code = ?,
        contact_name = ?, contact_phone = ?, contact_email = ?, sections_json = ?, theme_json = ?, updated_at = ?
       WHERE id = ? AND event_id = ?`,
      [...values, existing.id, eventId],
    );
    websiteId = existing.id;
  } else {
    const ins = await execute(
      `INSERT INTO event_websites
        (event_id, organization_id, slug, custom_title, cover_image_url, host_info, description, venue_name,
         directions_text, directions_url, programme_json, dress_code, contact_name, contact_phone, contact_email,
         sections_json, theme_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [eventId, orgId, slug, ...values.slice(0, -1), nowSql(), nowSql()],
    );
    websiteId = ins.insertId;
  }

  await logActivity({
    userId: req.authUser!.id,
    organizationId: orgId,
    action: existing ? 'website.updated' : 'website.created',
    entityType: 'event_website',
    entityId: websiteId,
    details: { eventId, slug },
    ipAddress: req.ip,
  });

  res.json({ website: formatWebsite(await loadWebsite(eventId)) });
});

router.post('/:eventId/website/publish', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const parsed = z.object({ published: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'published must be true or false.' });
    return;
  }
  let website = await loadWebsite(eventId);
  if (!website) {
    res.status(400).json({ error: 'Save the website details before publishing.' });
    return;
  }
  if (parsed.data.published) {
    const event = await queryOne<any>('SELECT status, privacy FROM events WHERE id = ?', [eventId]);
    if (event?.status !== 'published') {
      res.status(400).json({ error: 'Publish the event itself before publishing its website.' });
      return;
    }
    if (event.privacy === 'invite_only' || event.privacy === 'private') {
      res.status(400).json({
        error: 'A public website requires a public event. Change the event privacy to public first.',
      });
      return;
    }
  }
  await execute(
    'UPDATE event_websites SET is_published = ?, published_at = ?, updated_at = ? WHERE id = ?',
    [parsed.data.published ? 1 : 0, parsed.data.published ? nowSql() : null, nowSql(), website.id],
  );
  website = await loadWebsite(eventId);
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: parsed.data.published ? 'website.published' : 'website.unpublished',
    entityType: 'event_website',
    entityId: website.id,
    details: { eventId, slug: website.slug },
    ipAddress: req.ip,
  });
  res.json({ website: formatWebsite(website) });
});

router.get('/:eventId/website/announcements', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const website = await loadWebsite(eventId);
  const announcements = website
    ? await query('SELECT * FROM event_announcements WHERE event_website_id = ? ORDER BY is_pinned DESC, id DESC', [website.id])
    : [];
  res.json({ announcements });
});

router.post('/:eventId/website/announcements', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const parsed = z.object({
    title: z.string().trim().min(2).max(200),
    body: z.string().trim().min(2).max(2000),
    isPinned: z.boolean().default(false),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid announcement.' });
    return;
  }
  const website = await loadWebsite(eventId);
  if (!website) {
    res.status(400).json({ error: 'Save the website details first.' });
    return;
  }
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO event_announcements (event_website_id, organization_id, title, body, is_pinned, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      website.id,
      req.authUser!.organizationId,
      parsed.data.title,
      parsed.data.body,
      parsed.data.isPinned ? 1 : 0,
      timestamp,
      timestamp,
      timestamp,
    ],
  );
  const announcement = await queryOne('SELECT * FROM event_announcements WHERE id = ?', [ins.insertId]);
  res.status(201).json({ announcement });
});

router.delete('/:eventId/website/announcements/:announcementId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'websites.manage'))) return;
  const website = await loadWebsite(eventId);
  const result = await execute(
    'DELETE FROM event_announcements WHERE id = ? AND event_website_id = ?',
    [Number(req.params.announcementId), website?.id || 0],
  );
  if (!result.affectedRows) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  res.json({ ok: true });
});

router.get('/:eventId/website/rsvps', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'rsvps.manage'))) return;
  const rsvps = await query('SELECT * FROM event_website_rsvps WHERE event_id = ? ORDER BY id DESC', [eventId]);
  res.json({ rsvps });
});

export default router;
