import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';
import { getStructuredCategories } from '../utils/categoryQueries.ts';
import { generateReferenceCode } from '../utils/tokens.ts';
import { getTemplateBySlug, listTemplates } from '../utils/templateQueries.ts';
import { renderTemplatePreviewSvg } from '../utils/templateArtworkSvg.ts';
import { assertEventRsvpCapacity } from '../utils/rsvpCapacity.ts';
import { elementsToFrames, normalizeFrames, personalizeConfig } from '../../../shared/templateFrames.ts';

const router = Router();

router.get('/bootstrap', async (req, res) => {
  const categories = await getStructuredCategories();
  const collections = await query(
    'SELECT * FROM template_collections WHERE is_active = 1 ORDER BY sort_order ASC',
  );
  const plans = await query(
    'SELECT id, code, name_en, name_rw, description_en, description_rw, price_rwf, duration_days, event_limit, invitation_limit, storage_limit_mb, team_member_limit, features_json FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC',
  );
  const templates = await listTemplates({
    userId: req.authUser?.id ?? null,
  });
  const settingsRows = await query<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM platform_settings',
  );
  const settings: Record<string, string> = {};
  for (const row of settingsRows) {
    settings[row.setting_key] = row.setting_value;
  }

  res.json({
    categories,
    collections,
    plans: plans.map((p: any) => ({ ...p, features: JSON.parse(p.features_json || '[]') })),
    templates,
    settings,
  });
});

router.get('/categories', async (req, res) => {
  const { q = '' } = req.query as Record<string, string>;
  const categories = await getStructuredCategories({ search: q });
  res.json({ categories });
});

router.get('/collections', async (_req, res) => {
  const collections = await query<Record<string, any>>(
    `SELECT c.*,
      (SELECT COUNT(*) FROM templates t WHERE t.collection_slug = c.slug AND t.is_active = 1) AS template_count
     FROM template_collections c WHERE c.is_active = 1 ORDER BY c.sort_order ASC`,
  );
  res.json({ collections });
});

router.get('/templates/:slug/preview.svg', async (req, res) => {
  const template = await getTemplateBySlug(req.params.slug);
  if (!template || !template.is_active) {
    res.status(404).type('text/plain').send('Template preview not found.');
    return;
  }
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400');
  res.send(renderTemplatePreviewSvg(template));
});

router.get('/templates/:slug', async (req, res) => {
  const template = await getTemplateBySlug(req.params.slug);
  if (!template || !template.is_active) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  const translations = await query(
    'SELECT language, name, description, custom_text_json FROM template_translations WHERE template_id = ? ORDER BY language',
    [template.id],
  );
  const frames = Array.isArray(template.layout_config?.frames) && template.layout_config.frames.length
    ? normalizeFrames(template.layout_config.frames)
    : elementsToFrames(template.layout_config?.elements || [], template.category_slug || '');
  res.json({
    template: {
      ...template,
      frames,
      translations: translations.map((t: any) => ({
        ...t,
        customText: JSON.parse(t.custom_text_json || '{}'),
      })),
    },
  });
});

router.get('/templates', async (req, res) => {
  const q = req.query as Record<string, string>;
  const templates = await listTemplates({
    search: q.search || '',
    category: q.category || '',
    tier: q.tier || '',
    color: q.color || '',
    style: q.style || '',
    collection: q.collection || '',
    sort: q.sort || 'default',
    userId: req.authUser?.id ?? null,
  });
  res.json({ templates });
});

router.post('/contact', publicRateLimiter, async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(190),
    phone: z.string().trim().max(40).optional().default(''),
    subject: z.string().trim().min(3).max(200),
    message: z.string().trim().min(10).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all required fields.' });
    return;
  }

  const { name, email, phone, subject, message } = parsed.data;
  await execute(
    'INSERT INTO contact_inquiries (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)',
    [name, email, phone, subject, message],
  );
  res.status(201).json({ ok: true, message: 'Thank you. Our team has received your inquiry.' });
});

router.get('/invite/:token', publicRateLimiter, async (req, res) => {
  const { token } = req.params;
  const invite = await queryOne<any>(
    `SELECT
      i.id AS invitation_id, i.public_token, i.status AS invitation_status, i.authorized_guest_count, i.sent_at, i.opened_at,
      g.id AS guest_id, g.first_name, g.last_name, g.phone AS guest_phone_on_file, g.family_name, g.accompanying_guests_allowed, g.reference_code,
      e.id AS event_id, e.organization_id, e.created_by, e.title, e.description, e.organizer_name, e.main_image_url,
      e.event_date, e.start_time, e.end_time, e.timezone, e.venue_name, e.full_address, e.google_maps_url,
      e.contact_name, e.contact_phone, e.contact_email, e.dress_code, e.additional_instructions,
      e.status AS event_status, e.rsvp_deadline, e.allow_maybe_rsvp,
      e.rsvp_enabled, e.default_max_attendees, e.allow_accompanying_guests, e.require_accompanying_names,
      e.require_rsvp_phone, e.allow_rsvp_updates, e.show_qr_after_confirmation, e.enable_checkin,
      e.enable_downloadable_invitation, e.enable_programme, e.enable_gallery, e.enable_countdown, e.enable_directions,
      e.gallery_urls_json, e.category_details_json,
      e.contributions_enabled, e.contribution_target_rwf, e.contribution_instructions,
      c.name_en AS category_name_en, c.name_rw AS category_name_rw,
      sc.name_en AS subcategory_name_en, sc.name_rw AS subcategory_name_rw,
      o.logo_url AS organization_logo_url, o.name AS organization_name,
      q.qr_token, q.status AS qr_status, q.is_active AS qr_is_active
     FROM invitations i
     INNER JOIN guests g ON g.id = i.guest_id
     INNER JOIN events e ON e.id = i.event_id
     LEFT JOIN event_categories c ON c.id = e.category_id
     LEFT JOIN event_subcategories sc ON sc.id = e.subcategory_id
     LEFT JOIN organizations o ON o.id = e.organization_id
     LEFT JOIN qr_codes q ON q.invitation_id = i.id
     WHERE i.public_token = ?`,
    [token],
  );

  if (!invite) {
    res.status(404).json({ error: 'Invitation not found or link has been replaced.' });
    return;
  }

  // Record genuine open timestamp when accessed by guest
  if (!invite.opened_at) {
    const now = nowSql();
    const nextStatus =
      invite.invitation_status === 'generated' || invite.invitation_status === 'sent'
        ? 'opened'
        : invite.invitation_status;
    await execute('UPDATE invitations SET opened_at = ?, status = ?, updated_at = ? WHERE id = ?', [
      now,
      nextStatus,
      now,
      invite.invitation_id,
    ]);
    invite.opened_at = now;
    invite.invitation_status = nextStatus;
  }

  const schedules = await query(
    'SELECT id, title, description, start_time, end_time, location FROM event_schedules WHERE event_id = ? ORDER BY sort_order ASC, start_time ASC',
    [invite.event_id],
  );

  const designRow = await queryOne<{ design_json: string; template_id: number | null }>(
    'SELECT design_json, template_id FROM invitation_designs WHERE event_id = ?',
    [invite.event_id],
  );

  const rsvp = await queryOne<any>(
    'SELECT id, response, attendee_count, accompanying_count, accompanying_names, dietary_preferences, message_to_organizer, guest_phone, responded_at FROM rsvps WHERE invitation_id = ?',
    [invite.invitation_id],
  );

  const accompanyingGuests = rsvp
    ? await query<{ id: number; full_name: string }>(
        'SELECT id, full_name FROM accompanying_guests WHERE rsvp_id = ? ORDER BY id ASC',
        [rsvp.id],
      )
    : [];

  const contribStats = await queryOne<{ total_raised: number; total_count: number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total_raised, COUNT(*) AS total_count
     FROM contributions WHERE event_id = ? AND status = 'successful'`,
    [invite.event_id],
  );

  const allowAccompanyingGuests = Boolean(invite.allow_accompanying_guests ?? 1);
  const rawMaxAttendees = Number(
    invite.authorized_guest_count || 1 + Number(invite.accompanying_guests_allowed || 0),
  );
  const effectiveMaxAttendees = allowAccompanyingGuests ? Math.max(1, rawMaxAttendees) : 1;

  const showQrAfterConfirm = Boolean(invite.show_qr_after_confirmation ?? 1);
  const qrRevoked = invite.qr_is_active === 0 || invite.qr_status === 'revoked';
  const qrReady = Boolean(invite.qr_token) && !qrRevoked && (!showQrAfterConfirm || rsvp?.response === 'accepted');

  let qrCodeDataUrl: string | null = null;
  if (qrReady && invite.qr_token) {
    qrCodeDataUrl = await QRCode.toDataURL(invite.qr_token, {
      width: 300,
      margin: 2,
      color: { dark: '#172554', light: '#FFFFFF' },
    });
  }

  let galleryUrls: string[] = [];
  if (invite.gallery_urls_json) {
    try {
      const parsedGallery = JSON.parse(invite.gallery_urls_json);
      if (Array.isArray(parsedGallery)) galleryUrls = parsedGallery;
    } catch {
      galleryUrls = [];
    }
  }

  const deadlinePassed = Boolean(
    invite.rsvp_deadline && Date.now() > deadlineInstant(invite.rsvp_deadline, invite.timezone || 'Africa/Kigali'),
  );

    let parsedCategoryDetails: Record<string, string> = {};
    if (invite.category_details_json) {
      try {
        const parsed = JSON.parse(invite.category_details_json);
        if (parsed && typeof parsed === 'object') parsedCategoryDetails = parsed;
      } catch {
        parsedCategoryDetails = {};
      }
    }

    // Guest-specific design is a disposable copy: the stored master design and
    // template are never modified when a guest opens their invitation.
    let guestDesign = designRow ? JSON.parse(designRow.design_json || '{}') : null;
    if (guestDesign) {
      const personalization = await queryOne<{ qr_visible: number; data_json: string }>(
        `SELECT qr_visible, data_json FROM invitation_personalizations
         WHERE event_id = ? AND invitation_id = ? ORDER BY id DESC LIMIT 1`,
        [invite.event_id, invite.invitation_id],
      );
      let overrides: Record<string, string> = {};
      if (personalization?.data_json) {
        try {
          const parsed = JSON.parse(personalization.data_json);
          if (parsed && typeof parsed === 'object') overrides = parsed;
        } catch {
          overrides = {};
        }
      }
      guestDesign = personalizeConfig(guestDesign, {
        event: {
          title: invite.title,
          description: invite.description,
          organizer_name: invite.organizer_name,
          category: invite.category_name_en,
          celebrating_names: invite.title,
          date: invite.event_date,
          start_time: invite.start_time,
          end_time: invite.end_time,
          venue: invite.venue_name,
          address: invite.full_address,
          map_link: invite.google_maps_url,
          dress_code: invite.dress_code,
          rsvp_deadline: invite.rsvp_deadline,
          contact: [invite.contact_name, invite.contact_phone, invite.contact_email].filter(Boolean).join(' · '),
          logo: invite.organization_logo_url,
          main_photo: invite.main_image_url,
          gallery_images: galleryUrls,
          support_message: invite.additional_instructions,
          footer_notes: invite.additional_instructions,
        },
        guest: {
          full_name: [invite.first_name, invite.last_name].filter(Boolean).join(' '),
          first_name: invite.first_name,
          last_name: invite.last_name,
          family_name: invite.family_name,
        },
        invitation: {
          heading: invite.title,
          message: invite.description,
          qr_code: qrReady ? qrCodeDataUrl || '' : '',
        },
        schedules,
        overrides,
      }, 'desktop');
      if (personalization && Number(personalization.qr_visible) === 0) {
        guestDesign.elements = (guestDesign.elements || []).map((el: any) =>
          el.frameType === 'qr_code' || el.type === 'qr' ? { ...el, hidden: true } : el,
        );
        guestDesign.frames = (guestDesign.frames || []).map((frame: any) =>
          frame.type === 'qr_code' ? { ...frame, visible: false } : frame,
        );
      } else if (personalization && Number(personalization.qr_visible) === 1) {
        // An explicit organizer override must restore the frame too; the saved
        // master keeps its own default visibility and is never mutated here.
        guestDesign.elements = (guestDesign.elements || []).map((el: any) =>
          el.frameType === 'qr_code' || el.type === 'qr' ? { ...el, hidden: false } : el,
        );
        guestDesign.frames = (guestDesign.frames || []).map((frame: any) =>
          frame.type === 'qr_code' ? { ...frame, visible: true } : frame,
        );
      }
    }

    res.json({
    invitation: {
      id: invite.invitation_id,
      publicToken: invite.public_token,
      status: invite.invitation_status,
      authorizedGuestCount: effectiveMaxAttendees,
      openedAt: invite.opened_at,
      qrReady,
      qrStatus: invite.qr_status || (qrReady ? 'active' : 'inactive'),
      qrToken: qrReady ? invite.qr_token : null,
      qrCodeDataUrl,
    },
    guest: {
      id: invite.guest_id,
      firstName: invite.first_name,
      lastName: invite.last_name,
      familyName: invite.family_name,
      phone: invite.guest_phone_on_file || null,
      accompanyingAllowed: Math.max(0, effectiveMaxAttendees - 1),
      maxAttendees: effectiveMaxAttendees,
      referenceCode: invite.reference_code,
    },
    event: {
      id: invite.event_id,
      title: invite.title,
      description: invite.description,
      organizerName: invite.organizer_name,
      organizationName: invite.organization_name || invite.organizer_name,
      organizationLogoUrl: invite.organization_logo_url || null,
      categoryNameEn: invite.category_name_en || null,
      categoryNameRw: invite.category_name_rw || null,
      subcategoryNameEn: invite.subcategory_name_en || null,
      subcategoryNameRw: invite.subcategory_name_rw || null,
      categoryDetails: parsedCategoryDetails,
      mainImageUrl: invite.main_image_url,
      eventDate: invite.event_date,
      startTime: invite.start_time,
      endTime: invite.end_time,
      timezone: invite.timezone,
      venueName: invite.venue_name,
      fullAddress: invite.full_address,
      googleMapsUrl: invite.google_maps_url,
      contactName: invite.contact_name,
      contactPhone: invite.contact_phone,
      contactEmail: invite.contact_email,
      dressCode: invite.dress_code,
      additionalInstructions: invite.additional_instructions,
      rsvpDeadline: invite.rsvp_deadline,
      deadlinePassed,
      allowMaybeRsvp: Boolean(invite.allow_maybe_rsvp),
      rsvpEnabled: Boolean(invite.rsvp_enabled ?? 1),
      allowAccompanyingGuests,
      requireAccompanyingNames: Boolean(invite.require_accompanying_names),
      requireRsvpPhone: Boolean(invite.require_rsvp_phone),
      allowRsvpUpdates: Boolean(invite.allow_rsvp_updates ?? 1),
      showQrAfterConfirmation: showQrAfterConfirm,
      enableCheckin: Boolean(invite.enable_checkin ?? 1),
      enableDownloadableInvitation: Boolean(invite.enable_downloadable_invitation ?? 1),
      enableProgramme: Boolean(invite.enable_programme ?? 1),
      enableGallery: Boolean(invite.enable_gallery ?? 1),
      enableCountdown: Boolean(invite.enable_countdown ?? 1),
      enableDirections: Boolean(invite.enable_directions ?? 1),
      galleryUrls,
      contributionsEnabled: Boolean(invite.contributions_enabled),
      contributionTargetRwf: invite.contribution_target_rwf || 0,
      contributionInstructions: invite.contribution_instructions,
      contributionRaisedRwf: Number(contribStats?.total_raised || 0),
    },
    schedules,
    design: guestDesign,
    rsvp: rsvp
      ? {
          ...rsvp,
          accompanyingGuests: accompanyingGuests.map((ag) => ag.full_name),
        }
      : null,
  });
});

/** End of the deadline date in the event's own timezone, as a UTC instant. */
export function deadlineInstant(date: string, timeZone: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const localEnd = Date.UTC(year, month - 1, day, 23, 59, 59);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(localEnd));
    const value = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const asUtc = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
    return localEnd + (localEnd - asUtc);
  } catch {
    return localEnd;
  }
}

router.post('/invite/:token/rsvp', publicRateLimiter, async (req, res) => {
  const { token } = req.params;
  const schema = z.object({
    response: z.enum(['accepted', 'declined', 'maybe']),
    attendeeCount: z.number().int().min(1).max(50).default(1),
    accompanyingGuestNames: z.array(z.string().trim().max(150)).optional(),
    accompanyingNames: z.string().trim().max(500).optional().default(''),
    dietaryPreferences: z.string().trim().max(255).optional().default(''),
    messageToOrganizer: z.string().trim().max(1000).optional().default(''),
    guestPhone: z.string().trim().max(40).optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid RSVP data.' });
    return;
  }

  const invite = await queryOne<any>(
    `SELECT i.id AS invitation_id, i.event_id, i.guest_id, i.organization_id, i.authorized_guest_count,
            g.first_name, g.last_name, g.phone AS guest_phone_on_file, g.accompanying_guests_allowed,
            e.title AS event_title, e.created_by, e.rsvp_deadline, e.timezone, e.max_capacity, e.allow_maybe_rsvp,
            e.rsvp_enabled, e.allow_accompanying_guests, e.require_accompanying_names,
            e.require_rsvp_phone, e.allow_rsvp_updates, e.show_qr_after_confirmation,
            q.qr_token, q.is_active AS qr_is_active, q.status AS qr_status
     FROM invitations i
     INNER JOIN guests g ON g.id = i.guest_id
     INNER JOIN events e ON e.id = i.event_id
     LEFT JOIN qr_codes q ON q.invitation_id = i.id
     WHERE i.public_token = ?`,
    [token],
  );

  if (!invite) {
    res.status(404).json({ error: 'Invitation not found.' });
    return;
  }

  if (invite.rsvp_enabled === 0) {
    res.status(403).json({ error: 'RSVP submissions are currently disabled for this event.' });
    return;
  }

  if (invite.rsvp_deadline && Date.now() > deadlineInstant(invite.rsvp_deadline, invite.timezone || 'Africa/Kigali')) {
    res.status(400).json({ error: 'The RSVP deadline for this event has passed.' });
    return;
  }

  if (parsed.data.response === 'maybe' && !invite.allow_maybe_rsvp) {
    res.status(400).json({ error: 'Maybe responses are not enabled for this event.' });
    return;
  }

  let existingRsvp = await queryOne<{ id: number; response: string; attendee_count: number }>(
    'SELECT id, response, attendee_count FROM rsvps WHERE invitation_id = ?',
    [invite.invitation_id],
  );

  if (existingRsvp && invite.allow_rsvp_updates === 0) {
    res.status(403).json({ error: 'RSVP updates after initial submission are disabled for this event.' });
    return;
  }

  const allowAccompanying = Boolean(invite.allow_accompanying_guests ?? 1);
  const rawMaxAllowed = Number(invite.authorized_guest_count || 1 + Number(invite.accompanying_guests_allowed || 0));
  const maxAllowed = allowAccompanying ? Math.max(1, rawMaxAllowed) : 1;
  const effectiveCount = parsed.data.response === 'declined' ? 0 : parsed.data.attendeeCount;

  if (parsed.data.response !== 'declined' && effectiveCount > maxAllowed) {
    res.status(400).json({ error: `Your invitation allows a maximum of ${maxAllowed} attendee(s).` });
    return;
  }

  // Capacity is checked by the shared helper inside the write transaction so
  // simultaneous acceptances cannot overbook the event.
  const isAccepting = parsed.data.response === 'accepted';

  const accompanyingCount = parsed.data.response === 'declined' ? 0 : Math.max(0, effectiveCount - 1);

  let guestNamesList: string[] = [];
  if (Array.isArray(parsed.data.accompanyingGuestNames)) {
    guestNamesList = parsed.data.accompanyingGuestNames.map((n) => n.trim()).filter(Boolean);
  } else if (parsed.data.accompanyingNames.trim()) {
    guestNamesList = parsed.data.accompanyingNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  guestNamesList = parsed.data.response === 'declined' ? [] : guestNamesList.slice(0, accompanyingCount);

  if (
    parsed.data.response !== 'declined' &&
    accompanyingCount > 0 &&
    Boolean(invite.require_accompanying_names) &&
    guestNamesList.length < accompanyingCount
  ) {
    res.status(400).json({ error: `Please enter the name(s) of all ${accompanyingCount} accompanying guest(s).` });
    return;
  }

  const finalPhone = (parsed.data.guestPhone || invite.guest_phone_on_file || '').trim();
  if (parsed.data.response !== 'declined' && Boolean(invite.require_rsvp_phone) && !finalPhone) {
    res.status(400).json({ error: 'Please provide a contact phone number.' });
    return;
  }

  const accompanyingNamesJoined = guestNamesList.length > 0 ? guestNamesList.join(', ') : '';
  const now = nowSql();

  const savedRsvpId = await withTransaction(async () => {
    // Re-read inside the transaction so simultaneous updates see the latest
    // committed response instead of a stale snapshot taken before the lock.
    existingRsvp = await queryOne<{ id: number; response: string; attendee_count: number }>(
      'SELECT id, response, attendee_count FROM rsvps WHERE invitation_id = ?',
      [invite.invitation_id],
    );
    if (isAccepting) {
      await assertEventRsvpCapacity({
        eventId: invite.event_id,
        additionalAttendees: effectiveCount,
        maxCapacity: Number(invite.max_capacity ?? 500),
        excludeInvitationId: invite.invitation_id,
      });
    }
    let rsvpId: number;
    if (existingRsvp) {
      rsvpId = existingRsvp.id;
      await execute(
        `UPDATE rsvps
         SET response = ?, attendee_count = ?, accompanying_count = ?, accompanying_names = ?,
             dietary_preferences = ?, message_to_organizer = ?, guest_phone = ?, responded_at = ?, updated_at = ?
         WHERE id = ?`,
        [
          parsed.data.response,
          effectiveCount,
          accompanyingCount,
          accompanyingNamesJoined,
          parsed.data.dietaryPreferences,
          parsed.data.messageToOrganizer,
          finalPhone || null,
          now,
          now,
          rsvpId,
        ],
      );
    } else {
      const ins = await execute(
        `INSERT INTO rsvps (
           invitation_id, event_id, guest_id, response, attendee_count, accompanying_count,
           accompanying_names, dietary_preferences, message_to_organizer, guest_phone, responded_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invite.invitation_id,
          invite.event_id,
          invite.guest_id,
          parsed.data.response,
          effectiveCount,
          accompanyingCount,
          accompanyingNamesJoined,
          parsed.data.dietaryPreferences,
          parsed.data.messageToOrganizer,
          finalPhone || null,
          now,
        ],
      );
      rsvpId = ins.insertId;
    }

    await execute('DELETE FROM accompanying_guests WHERE rsvp_id = ?', [rsvpId]);
    for (const fullName of guestNamesList) {
      await execute('INSERT INTO accompanying_guests (rsvp_id, full_name) VALUES (?, ?)', [rsvpId, fullName]);
    }

    await execute(
      `INSERT INTO rsvp_history (invitation_id, previous_response, new_response, previous_count, new_count, changed_by, notes, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        invite.invitation_id,
        existingRsvp?.response ?? null,
        parsed.data.response,
        existingRsvp?.attendee_count ?? null,
        effectiveCount,
        'Guest (Self-Service)',
        existingRsvp ? 'Guest updated RSVP' : 'Guest submitted RSVP',
        now,
      ],
    );

    await execute('UPDATE invitations SET status = ?, updated_at = ? WHERE id = ?', [
      parsed.data.response,
      now,
      invite.invitation_id,
    ]);

    const showQrAfterConfirm = Boolean(invite.show_qr_after_confirmation ?? 1);
    const nextQrStatus = parsed.data.response === 'accepted'
      ? 'active'
      : showQrAfterConfirm
        ? 'inactive'
        : 'active';
    await execute("UPDATE qr_codes SET status = ?, updated_at = ? WHERE invitation_id = ? AND status != 'revoked'", [
      nextQrStatus,
      now,
      invite.invitation_id,
    ]);

    return rsvpId;
  });

  await deliverNotification({
    userId: invite.created_by,
    organizationId: invite.organization_id,
    type: existingRsvp ? 'rsvp_update' : 'rsvp',
    title: `${existingRsvp ? 'RSVP update' : 'New RSVP'}: ${invite.first_name} ${invite.last_name}`,
    message: `${invite.first_name} ${invite.last_name} responded "${parsed.data.response}" (${effectiveCount} attendee(s)) for ${invite.event_title}.`,
    linkUrl: '/dashboard/rsvps',
  });

  await logActivity({
    organizationId: invite.organization_id,
    action: existingRsvp ? 'rsvp.updated' : 'rsvp.submitted',
    entityType: 'rsvp',
    entityId: invite.invitation_id,
    details: { response: parsed.data.response, attendeeCount: effectiveCount },
    ipAddress: req.ip,
  });

  const saved = await queryOne('SELECT * FROM rsvps WHERE id = ?', [savedRsvpId]);
  const savedNames = await query<{ full_name: string }>(
    'SELECT full_name FROM accompanying_guests WHERE rsvp_id = ? ORDER BY id ASC',
    [savedRsvpId],
  );

  const showQrAfterConfirm = Boolean(invite.show_qr_after_confirmation ?? 1);
  const qrRevoked = invite.qr_is_active === 0 || invite.qr_status === 'revoked';
  const qrReady =
    Boolean(invite.qr_token) && !qrRevoked && (!showQrAfterConfirm || parsed.data.response === 'accepted');

  let qrCodeDataUrl: string | null = null;
  if (qrReady && invite.qr_token) {
    qrCodeDataUrl = await QRCode.toDataURL(invite.qr_token, {
      width: 300,
      margin: 2,
      color: { dark: '#172554', light: '#FFFFFF' },
    });
  }

  res.json({
    rsvp: {
      ...saved,
      accompanyingGuests: savedNames.map((n) => n.full_name),
    },
    qrReady,
    qrToken: qrReady ? invite.qr_token : null,
    qrCodeDataUrl,
  });
});

router.post('/invite/:token/contribute', publicRateLimiter, async (req, res) => {
  const { token } = req.params;
  const schema = z.object({
    contributorName: z.string().trim().min(2).max(150),
    contributorPhone: z.string().trim().min(8).max(40),
    contributorEmail: z.string().trim().email().optional().or(z.literal('')),
    amount: z.number().int().min(500).max(50000000),
    provider: z.enum(['mtn_momo', 'airtel_money', 'card_gateway']),
    message: z.string().trim().max(500).optional().default(''),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contribution input.' });
    return;
  }

  const invite = await queryOne<any>(
    `SELECT i.event_id, i.guest_id, i.organization_id, e.contributions_enabled, e.title, e.created_by
     FROM invitations i
     INNER JOIN events e ON e.id = i.event_id
     WHERE i.public_token = ?`,
    [token],
  );

  if (!invite) {
    res.status(404).json({ error: 'Invitation not found.' });
    return;
  }

  if (!invite.contributions_enabled) {
    res.status(400).json({ error: 'Contributions are not enabled for this event.' });
    return;
  }

  const reference = generateReferenceCode('PAY');
  const payRes = await execute(
    `INSERT INTO payments (organization_id, event_id, purpose, provider, reference, amount, currency, status, metadata_json)
     VALUES (?, ?, 'contribution', ?, ?, ?, 'RWF', 'pending', ?)`,
    [
      invite.organization_id,
      invite.event_id,
      parsed.data.provider,
      reference,
      parsed.data.amount,
      JSON.stringify({ contributorName: parsed.data.contributorName, phone: parsed.data.contributorPhone }),
    ],
  );

  await execute(
    `INSERT INTO contributions (event_id, guest_id, payment_id, contributor_name, contributor_phone, contributor_email, amount, currency, message, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'RWF', ?, 'pending')`,
    [
      invite.event_id,
      invite.guest_id,
      payRes.insertId,
      parsed.data.contributorName,
      parsed.data.contributorPhone,
      parsed.data.contributorEmail || null,
      parsed.data.amount,
      parsed.data.message,
    ],
  );

  await deliverNotification({
    userId: invite.created_by,
    organizationId: invite.organization_id,
    type: 'contribution',
    title: `Contribution Initiated (${parsed.data.amount.toLocaleString()} RWF)`,
    message: `${parsed.data.contributorName} initiated a ${parsed.data.provider.replace('_', ' ')} contribution for ${invite.title} (Ref: ${reference}).`,
    linkUrl: '/dashboard/contributions',
  });

  res.status(201).json({
    reference,
    status: 'pending',
    provider: parsed.data.provider,
    message:
      'Contribution request recorded as pending. Payment completes once confirmed by your configured mobile money / card gateway callback or verified by the organizer.',
  });
});

export default router;
