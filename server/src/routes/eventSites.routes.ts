import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';
import { assertEventRsvpCapacity } from '../utils/rsvpCapacity.ts';
import { deadlineInstant } from './public.routes.ts';
import { WEBSITE_SECTION_KEYS } from './websites.routes.ts';

const router = Router();

function safeJson(value: string | null | undefined, fallback: any) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_SECTIONS = Object.fromEntries(WEBSITE_SECTION_KEYS.map((key) => [key, true]));

function formatSite(row: any) {
  const sections = { ...DEFAULT_SECTIONS, ...safeJson(row.sections_json, {}) };
  return {
    website: {
      id: row.id,
      slug: row.slug,
      customTitle: row.custom_title,
      coverImageUrl: row.cover_image_url,
      hostInfo: row.host_info,
      description: row.description,
      venueName: row.venue_name,
      directionsText: row.directions_text,
      directionsUrl: row.directions_url,
      programme: safeJson(row.programme_json, []),
      dressCode: row.dress_code,
      contactName: sections.contact ? row.contact_name : null,
      contactPhone: sections.contact ? row.contact_phone : null,
      contactEmail: sections.contact ? row.contact_email : null,
      sections,
      theme: { primary: '#172554', accent: '#D4AF37', background: '#FAF5E9', ...safeJson(row.theme_json, {}) },
      publishedAt: row.published_at,
    },
    event: {
      id: row.event_id,
      title: row.title,
      organizerName: row.organizer_name,
      eventDate: row.event_date,
      startTime: row.start_time,
      endTime: row.end_time,
      venueName: row.venue_name,
      mainImageUrl: row.main_image_url,
      rsvpDeadline: row.rsvp_deadline,
      maxCapacity: row.max_capacity,
      timezone: row.timezone || 'Africa/Kigali',
      privacy: row.privacy,
    },
    organization: { name: row.organization_name, logoUrl: row.logo_url },
  };
}

router.get('/event-sites/:slug', publicRateLimiter, async (req, res) => {
  const row = await queryOne<any>(
    `SELECT w.*, e.title, e.organizer_name, e.main_image_url, e.event_date, e.start_time, e.end_time,
      e.rsvp_deadline, e.max_capacity, e.privacy, e.timezone, e.status AS event_status, e.enable_gallery,
      o.name AS organization_name, o.logo_url
     FROM event_websites w
     INNER JOIN events e ON e.id = w.event_id
     INNER JOIN organizations o ON o.id = w.organization_id
     WHERE w.slug = ? AND w.is_published = 1 AND e.status = 'published' AND e.privacy = 'public'`,
    [req.params.slug],
  );
  if (!row) {
    res.status(404).json({ error: 'This event website is not available.' });
    return;
  }
  const payload = formatSite(row);
  const sections = payload.website.sections;
  const announcements = sections.announcements
    ? await query(
        'SELECT id, title, body, is_pinned, published_at FROM event_announcements WHERE event_website_id = ? AND published_at IS NOT NULL ORDER BY is_pinned DESC, published_at DESC',
        [row.id],
      )
    : [];
  const schedules = sections.programme
    ? await query(
        'SELECT id, title, description, start_time, end_time, location FROM event_schedules WHERE event_id = ? ORDER BY sort_order ASC, id ASC',
        [row.event_id],
      )
    : [];

  // Live gallery and gift registry honour the website section switches.
  const gallery =
    sections.gallery && row.enable_gallery
      ? {
          albums: await query(
            `SELECT id, name, description, cover_image_url, guest_contributions_enabled
             FROM gallery_albums WHERE event_id = ? AND visibility = 'public' ORDER BY id ASC`,
            [row.event_id],
          ),
          photos: await query(
            `SELECT p.id, p.album_id, p.image_url, p.caption, p.contributor_name
             FROM gallery_photos p
             INNER JOIN gallery_albums a ON a.id = p.album_id
             WHERE p.event_id = ? AND p.status = 'approved' AND a.visibility = 'public'
             ORDER BY p.id DESC`,
            [row.event_id],
          ),
        }
      : null;
  const registryRow = sections.gifts
    ? await queryOne<any>(
        'SELECT id, welcome_message FROM gift_registries WHERE event_id = ? AND visibility = ?',
        [row.event_id, 'public'],
      )
    : null;
  const gifts = registryRow
    ? {
        registry: registryRow,
        items: await query(
          `SELECT id, name, description, image_url, price_rwf, status
           FROM gift_items WHERE registry_id = ? ORDER BY id ASC`,
          [registryRow.id],
        ),
      }
    : null;

  // Digital tickets are exposed only when the website's tickets section is enabled.
  const ticketRows = sections.tickets
    ? await query<any>(
        `SELECT c.*,
           (SELECT COUNT(*) FROM ticket_registrations r
            WHERE r.category_id = c.id AND r.status IN ('confirmed', 'pending')) AS sold
         FROM ticket_categories c
         WHERE c.event_id = ? AND c.is_active = 1
         ORDER BY c.id ASC`,
        [row.event_id],
      )
    : [];
  const tickets = sections.tickets
    ? {
        categories: ticketRows.map((category) => {
          const capacity = category.capacity === null ? null : Number(category.capacity);
          return {
            id: category.id,
            name: category.name,
            description: category.description,
            kind: category.kind,
            priceRwf: Number(category.price_rwf || 0),
            capacity,
            remaining: capacity === null ? null : Math.max(0, capacity - Number(category.sold || 0)),
            salesDeadline: category.sales_deadline,
          };
        }),
      }
    : null;

  res.json({ ...payload, announcements, schedules, gallery, gifts, tickets });
});

router.post('/event-sites/:slug/rsvp', publicRateLimiter, async (req, res) => {
  const row = await queryOne<any>(
    `SELECT w.*, e.id AS event_id, e.organization_id, e.created_by, e.title, e.rsvp_deadline, e.max_capacity, e.timezone, e.status AS event_status, e.privacy
     FROM event_websites w
     INNER JOIN events e ON e.id = w.event_id
     WHERE w.slug = ? AND w.is_published = 1 AND e.status = 'published' AND e.privacy = 'public'`,
    [req.params.slug],
  );
  if (!row) {
    res.status(404).json({ error: 'This event website is not available.' });
    return;
  }
  const sections = { ...DEFAULT_SECTIONS, ...safeJson(row.sections_json, {}) };
  if (!sections.rsvp) {
    res.status(403).json({ error: 'RSVP is not enabled for this event.' });
    return;
  }
  const parsed = z.object({
    guestName: z.string().trim().min(2).max(190),
    guestEmail: z.union([z.string().trim().email().max(190), z.literal('')]).default(''),
    guestPhone: z.string().trim().max(40).default(''),
    attendeeCount: z.number().int().min(1).max(30).default(1),
    message: z.string().trim().max(1000).default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check your RSVP details.' });
    return;
  }
  if (
    row.rsvp_deadline &&
    Date.now() > deadlineInstant(row.rsvp_deadline, row.timezone || 'Africa/Kigali')
  ) {
    res.status(400).json({ error: 'The RSVP deadline has passed.' });
    return;
  }
  const d = parsed.data;
  const timestamp = nowSql();
  // The capacity check and insert share a transaction: two simultaneous
  // website acceptances must not both see the same free seats.
  const ins = await withTransaction(async () => {
    await assertEventRsvpCapacity({
      eventId: row.event_id,
      additionalAttendees: d.attendeeCount,
      maxCapacity: Number(row.max_capacity),
    });
    return execute(
      `INSERT INTO event_website_rsvps
        (event_website_id, event_id, organization_id, guest_name, guest_email, guest_phone, attendee_count, message, response, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`,
      [row.id, row.event_id, row.organization_id, d.guestName, d.guestEmail || null, d.guestPhone || null, d.attendeeCount, d.message || null, timestamp, timestamp],
    );
  });

  const recipientIds = new Set<number>([Number(row.created_by)]);
  const team = await query<{ user_id: number }>(
    "SELECT user_id FROM event_team_members WHERE event_id = ? AND status = 'active'",
    [row.event_id],
  ).catch(() => [] as { user_id: number }[]);
  for (const member of team) recipientIds.add(Number(member.user_id));
  for (const userId of recipientIds) {
    await deliverNotification({
      userId,
      organizationId: row.organization_id,
      type: 'rsvp',
      title: 'New website RSVP',
      message: `${d.guestName} confirmed ${d.attendeeCount} attendee(s) for ${row.title}.`,
      linkUrl: `/dashboard/events/${row.event_id}/website`,
    });
  }
  await logActivity({
    userId: null,
    organizationId: row.organization_id,
    action: 'website.rsvp_submitted',
    entityType: 'event_website_rsvp',
    entityId: ins.insertId,
    details: { eventId: row.event_id, slug: row.slug, attendeeCount: d.attendeeCount },
    ipAddress: req.ip,
  });

  res.status(201).json({
    ok: true,
    reference: `WRSVP-${String(ins.insertId).padStart(6, '0')}`,
    message: 'Thank you. Your RSVP has been received.',
  });
});

export default router;
