import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { imageUpload, removeUploadedFile, verifyUploadedImage } from '../middleware/upload.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification, notifyEventStakeholders } from '../utils/notifications.ts';

export const galleryGiftsPublicRouter = Router();
export const galleryGiftsRouter = Router();

const VISIBILITIES = ['public', 'guests', 'private'] as const;
const IMAGE_URL = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => value.startsWith('/uploads/') || /^https?:\/\//i.test(value), {
    message: 'Use an uploaded image path or an http(s) image URL.',
  });

function uploadSingleImage(req: Request, res: Response, next: NextFunction) {
  imageUpload.single('file')(req, res, (err: any) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Invalid image upload.' });
      return;
    }
    next();
  });
}

function discardUpload(req: Request): void {
  if (req.file) removeUploadedFile(req.file.path);
}

/** Multer checks the declared MIME type; also verify the real file header. */
function rejectInvalidImage(req: Request, res: Response): boolean {
  if (!req.file) {
    res.status(400).json({ error: 'Choose a JPG, PNG or WebP image (max 5 MB).' });
    return true;
  }
  const invalidReason = verifyUploadedImage(req.file.path, req.file.mimetype);
  if (invalidReason) {
    removeUploadedFile(req.file.path);
    res.status(400).json({ error: invalidReason });
    return true;
  }
  return false;
}

async function publicEvent(eventId: number, requireGallery: boolean) {
  const event = await queryOne<any>(
    `SELECT id, organization_id, created_by, status, privacy, enable_gallery FROM events WHERE id = ?`,
    [eventId],
  );
  if (!event || event.status !== 'published' || event.privacy !== 'public') return null;
  if (requireGallery && !event.enable_gallery) return null;
  return event;
}

async function assertEventId(res: Response, table: string, id: number, permission: string, req: Request): Promise<number | null> {
  const row = await queryOne<{ event_id: number }>(`SELECT event_id FROM ${table} WHERE id = ?`, [id]);
  if (!row) {
    res.status(404).json({ error: 'Record not found.' });
    return null;
  }
  if (!(await assertEventPermission(req, res, Number(row.event_id), permission))) return null;
  return Number(row.event_id);
}

/* ------------------------------------------------------------------ */
/* Public gallery                                                       */
/* ------------------------------------------------------------------ */

galleryGiftsPublicRouter.get('/events/:eventId/gallery', publicRateLimiter, async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await publicEvent(eventId, true))) {
    res.status(404).json({ error: 'Gallery is not available.' });
    return;
  }
  const albums = await query<any>(
    `SELECT id, name, description, cover_image_url, guest_contributions_enabled
     FROM gallery_albums
     WHERE event_id = ? AND visibility = 'public'
     ORDER BY id ASC`,
    [eventId],
  );
  const photos = await query<any>(
    `SELECT p.id, p.album_id, p.image_url, p.caption, p.contributor_name, p.created_at
     FROM gallery_photos p
     INNER JOIN gallery_albums a ON a.id = p.album_id
     WHERE p.event_id = ? AND p.status = 'approved' AND a.visibility = 'public'
     ORDER BY p.id DESC`,
    [eventId],
  );
  res.json({
    albums: albums.map((album) => ({
      ...album,
      guestContributionsEnabled: Boolean(album.guest_contributions_enabled),
    })),
    photos,
  });
});

galleryGiftsPublicRouter.post(
  '/events/:eventId/gallery/contribute',
  publicRateLimiter,
  uploadSingleImage,
  async (req, res) => {
    const eventId = Number(req.params.eventId);
    if (rejectInvalidImage(req, res)) return;
    const event = await publicEvent(eventId, true);
    if (!event) {
      discardUpload(req);
      res.status(404).json({ error: 'Gallery is not available.' });
      return;
    }
    const parsed = z
      .object({
        albumId: z.coerce.number().int().positive(),
        contributorName: z.string().trim().min(2).max(120),
        caption: z.string().trim().max(300).default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      discardUpload(req);
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contribution.' });
      return;
    }
    const album = await queryOne<any>(
      `SELECT id FROM gallery_albums
       WHERE id = ? AND event_id = ? AND visibility != 'private' AND guest_contributions_enabled = 1`,
      [parsed.data.albumId, eventId],
    );
    if (!album) {
      discardUpload(req);
      res.status(403).json({ error: 'This album does not accept guest photos.' });
      return;
    }
    const timestamp = nowSql();
    const inserted = await execute(
      `INSERT INTO gallery_photos
        (album_id, event_id, image_url, caption, contributor_name, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
      [
        album.id,
        eventId,
        `/uploads/${req.file!.filename}`,
        parsed.data.caption || null,
        parsed.data.contributorName,
        timestamp,
        timestamp,
      ],
    );
    await notifyEventStakeholders({
      eventId,
      organizationId: event.organization_id,
      type: 'gallery_photo',
      title: 'New guest photo awaiting approval',
      message: `${parsed.data.contributorName} contributed a photo to your event gallery.`,
      linkUrl: `/dashboard/gallery?eventId=${eventId}`,
    });
    res.status(201).json({ id: inserted.insertId, status: 'pending', message: 'Photo submitted for organizer approval.' });
  },
);

/* ------------------------------------------------------------------ */
/* Public gift registry                                                 */
/* ------------------------------------------------------------------ */

galleryGiftsPublicRouter.get('/events/:eventId/gifts', publicRateLimiter, async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await publicEvent(eventId, false))) {
    res.status(404).json({ error: 'Gift registry is not available.' });
    return;
  }
  const registry = await queryOne<any>(
    'SELECT id, welcome_message, visibility FROM gift_registries WHERE event_id = ? AND visibility = ?',
    [eventId, 'public'],
  );
  if (!registry) {
    res.json({ registry: null, items: [] });
    return;
  }
  const items = await query<any>(
    `SELECT id, name, description, image_url, price_rwf, status
     FROM gift_items WHERE registry_id = ? ORDER BY id ASC`,
    [registry.id],
  );
  res.json({ registry, items });
});

galleryGiftsPublicRouter.post('/events/:eventId/gifts/:itemId/reserve', publicRateLimiter, async (req, res) => {
  const eventId = Number(req.params.eventId);
  const event = await publicEvent(eventId, false);
  if (!event) {
    res.status(404).json({ error: 'Gift registry is not available.' });
    return;
  }
  const parsed = z.object({ guestName: z.string().trim().min(2).max(120) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter your name.' });
    return;
  }
  const gift = await queryOne<any>(
    `SELECT gi.id, gi.name, gi.status FROM gift_items gi
     INNER JOIN gift_registries gr ON gr.id = gi.registry_id
     WHERE gi.id = ? AND gi.event_id = ? AND gr.visibility = ?`,
    [Number(req.params.itemId), eventId, 'public'],
  );
  if (!gift) {
    res.status(404).json({ error: 'Gift not found.' });
    return;
  }
  if (gift.status !== 'available') {
    res.status(409).json({ error: 'This gift has already been reserved.' });
    return;
  }
  const timestamp = nowSql();
  const updated = await execute(
    `UPDATE gift_items SET status = 'reserved', reserved_by_name = ?, reserved_by_user_id = ?, reserved_at = ?, updated_at = ?
     WHERE id = ? AND status = 'available'`,
    [parsed.data.guestName, req.authUser?.id ?? null, timestamp, timestamp, gift.id],
  );
  if (!updated.affectedRows) {
    res.status(409).json({ error: 'This gift has already been reserved.' });
    return;
  }
  await notifyEventStakeholders({
    eventId,
    organizationId: event.organization_id,
    type: 'gift_reserved',
    title: 'Gift reserved',
    message: `${parsed.data.guestName} reserved "${gift.name}" from your gift registry.`,
    linkUrl: `/dashboard/gifts?eventId=${eventId}`,
  });
  res.json({ ok: true, message: `You reserved "${gift.name}". No payment details are collected here.` });
});

/* ------------------------------------------------------------------ */
/* Organizer gallery management                                         */
/* ------------------------------------------------------------------ */

// Mounted at /api: only guard this router's organizer routes so routers
// mounted later are not accidentally protected by this middleware.
galleryGiftsRouter.use((req, res, next) => {
  const privatePrefixes = ['/events/', '/gallery/', '/gifts/'];
  if (!privatePrefixes.some((prefix) => req.path.startsWith(prefix))) {
    next();
    return;
  }
  requireAuth(req, res, next);
});

galleryGiftsRouter.get('/events/:eventId/gallery/admin', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'gallery.manage'))) return;
  const albums = await query<any>(
    `SELECT a.*, (SELECT COUNT(*) FROM gallery_photos p WHERE p.album_id = a.id) AS photo_count,
      (SELECT COUNT(*) FROM gallery_photos p WHERE p.album_id = a.id AND p.status = 'pending') AS pending_count
     FROM gallery_albums a WHERE a.event_id = ? ORDER BY a.id ASC`,
    [eventId],
  );
  const photos = await query<any>(
    `SELECT p.*, a.name AS album_name FROM gallery_photos p
     INNER JOIN gallery_albums a ON a.id = p.album_id
     WHERE p.event_id = ? ORDER BY p.status = 'pending' DESC, p.id DESC`,
    [eventId],
  );
  res.json({
    albums: albums.map((album) => ({ ...album, guestContributionsEnabled: Boolean(album.guest_contributions_enabled) })),
    photos,
  });
});

galleryGiftsRouter.post('/events/:eventId/gallery/albums', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'gallery.manage'))) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190),
      description: z.string().trim().max(1000).default(''),
      coverImageUrl: IMAGE_URL.optional().default(''),
      visibility: z.enum(VISIBILITIES).default('public'),
      guestContributionsEnabled: z.boolean().default(false),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid album.' });
    return;
  }
  const event = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [eventId]);
  const timestamp = nowSql();
  const inserted = await execute(
    `INSERT INTO gallery_albums
      (event_id, organization_id, name, description, cover_image_url, visibility, guest_contributions_enabled, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      eventId,
      event?.organization_id || req.authUser!.organizationId,
      parsed.data.name,
      parsed.data.description || null,
      parsed.data.coverImageUrl || null,
      parsed.data.visibility,
      parsed.data.guestContributionsEnabled ? 1 : 0,
      req.authUser!.id,
      timestamp,
      timestamp,
    ],
  );
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'gallery.album_created',
    entityType: 'gallery_album',
    entityId: inserted.insertId,
    ipAddress: req.ip,
  });
  res.status(201).json({ album: await queryOne('SELECT * FROM gallery_albums WHERE id = ?', [inserted.insertId]) });
});

galleryGiftsRouter.patch('/gallery/albums/:albumId', async (req, res) => {
  const albumId = Number(req.params.albumId);
  if (!(await assertEventId(res, 'gallery_albums', albumId, 'gallery.manage', req))) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190).optional(),
      description: z.string().trim().max(1000).optional(),
      coverImageUrl: IMAGE_URL.nullable().optional(),
      visibility: z.enum(VISIBILITIES).optional(),
      guestContributionsEnabled: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid album update.' });
    return;
  }
  const mapping: Record<string, string> = {
    name: 'name', description: 'description', coverImageUrl: 'cover_image_url', visibility: 'visibility',
  };
  const updates: string[] = [];
  const values: any[] = [];
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined) continue;
    if (key === 'guestContributionsEnabled') {
      updates.push('guest_contributions_enabled = ?');
      values.push(value ? 1 : 0);
    } else {
      updates.push(`${mapping[key]} = ?`);
      values.push(value === '' ? null : value);
    }
  }
  if (!updates.length) {
    res.status(400).json({ error: 'No album fields to update.' });
    return;
  }
  await execute(`UPDATE gallery_albums SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`, [
    ...values,
    nowSql(),
    albumId,
  ]);
  res.json({ ok: true });
});

async function insertPhoto(
  req: Request,
  res: Response,
  albumId: number,
  imageUrl: string,
  caption: string,
  uploadedBy: number | null,
  status: 'approved' | 'pending',
  contributorName: string | null,
) {
  const album = await queryOne<any>('SELECT event_id FROM gallery_albums WHERE id = ?', [albumId]);
  if (!album) {
    res.status(404).json({ error: 'Album not found.' });
    return;
  }
  const timestamp = nowSql();
  const inserted = await execute(
    `INSERT INTO gallery_photos
      (album_id, event_id, image_url, caption, uploaded_by, contributor_name, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [albumId, album.event_id, imageUrl, caption || null, uploadedBy, contributorName, status, timestamp, timestamp],
  );
  res.status(201).json({ photo: await queryOne('SELECT * FROM gallery_photos WHERE id = ?', [inserted.insertId]) });
}

galleryGiftsRouter.post('/gallery/albums/:albumId/photos', async (req, res) => {
  const albumId = Number(req.params.albumId);
  if (!(await assertEventId(res, 'gallery_albums', albumId, 'gallery.manage', req))) return;
  const parsed = z
    .object({
      imageUrl: IMAGE_URL,
      caption: z.string().trim().max(300).default(''),
      status: z.enum(['approved', 'pending']).default('approved'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid photo.' });
    return;
  }
  await insertPhoto(req, res, albumId, parsed.data.imageUrl, parsed.data.caption, req.authUser!.id, parsed.data.status, null);
});

galleryGiftsRouter.post('/gallery/albums/:albumId/photos/upload', uploadSingleImage, async (req, res) => {
  if (rejectInvalidImage(req, res)) return;
  const albumId = Number(req.params.albumId);
  if (!(await assertEventId(res, 'gallery_albums', albumId, 'gallery.manage', req))) {
    discardUpload(req);
    return;
  }
  const caption = z.string().trim().max(300).default('').safeParse(req.body?.caption || '');
  await insertPhoto(
    req,
    res,
    albumId,
    `/uploads/${req.file!.filename}`,
    caption.success ? caption.data : '',
    req.authUser!.id,
    'approved',
    null,
  );
});

galleryGiftsRouter.patch('/gallery/photos/:photoId/status', async (req, res) => {
  const photoId = Number(req.params.photoId);
  const eventId = await assertEventId(res, 'gallery_photos', photoId, 'gallery.manage', req);
  if (!eventId) return;
  const parsed = z.object({ status: z.enum(['approved', 'rejected']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  await execute('UPDATE gallery_photos SET status = ?, updated_at = ? WHERE id = ?', [
    parsed.data.status,
    nowSql(),
    photoId,
  ]);
  await deliverNotification({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    type: 'gallery_photo',
    title: `Photo ${parsed.data.status}`,
    message: `A gallery photo was ${parsed.data.status}.`,
    linkUrl: `/dashboard/gallery?eventId=${eventId}`,
  });
  res.json({ ok: true });
});

galleryGiftsRouter.delete('/gallery/photos/:photoId', async (req, res) => {
  const photoId = Number(req.params.photoId);
  if (!(await assertEventId(res, 'gallery_photos', photoId, 'gallery.manage', req))) return;
  await execute('DELETE FROM gallery_photos WHERE id = ?', [photoId]);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Organizer gift registry management                                   */
/* ------------------------------------------------------------------ */

galleryGiftsRouter.get('/events/:eventId/gifts/admin', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'gifts.manage'))) return;
  const registry = await queryOne<any>('SELECT * FROM gift_registries WHERE event_id = ?', [eventId]);
  const items = registry
    ? await query<any>('SELECT * FROM gift_items WHERE registry_id = ? ORDER BY id ASC', [registry.id])
    : [];
  res.json({ registry, items });
});

galleryGiftsRouter.post('/events/:eventId/gifts', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'gifts.manage'))) return;
  const parsed = z
    .object({
      visibility: z.enum(VISIBILITIES).default('public'),
      welcomeMessage: z.string().trim().max(2000).default(''),
    })
    .safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registry.' });
    return;
  }
  const existing = await queryOne<{ id: number }>('SELECT id FROM gift_registries WHERE event_id = ?', [eventId]);
  if (existing) {
    await execute(
      'UPDATE gift_registries SET visibility = ?, welcome_message = ?, updated_at = ? WHERE id = ?',
      [parsed.data.visibility, parsed.data.welcomeMessage || null, nowSql(), existing.id],
    );
    res.json({ registry: await queryOne('SELECT * FROM gift_registries WHERE id = ?', [existing.id]) });
    return;
  }
  const event = await queryOne<{ organization_id: number }>('SELECT organization_id FROM events WHERE id = ?', [eventId]);
  const timestamp = nowSql();
  const inserted = await execute(
    `INSERT INTO gift_registries (event_id, organization_id, visibility, welcome_message, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      eventId,
      event?.organization_id || req.authUser!.organizationId,
      parsed.data.visibility,
      parsed.data.welcomeMessage || null,
      req.authUser!.id,
      timestamp,
      timestamp,
    ],
  );
  res.status(201).json({ registry: await queryOne('SELECT * FROM gift_registries WHERE id = ?', [inserted.insertId]) });
});

galleryGiftsRouter.patch('/gifts/registries/:registryId', async (req, res) => {
  const registryId = Number(req.params.registryId);
  const eventId = await assertEventId(res, 'gift_registries', registryId, 'gifts.manage', req);
  if (!eventId) return;
  const parsed = z
    .object({
      visibility: z.enum(VISIBILITIES).optional(),
      welcomeMessage: z.string().trim().max(2000).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registry update.' });
    return;
  }
  const updates: string[] = [];
  const values: any[] = [];
  if (parsed.data.visibility) {
    updates.push('visibility = ?');
    values.push(parsed.data.visibility);
  }
  if (parsed.data.welcomeMessage !== undefined) {
    updates.push('welcome_message = ?');
    values.push(parsed.data.welcomeMessage || null);
  }
  if (!updates.length) {
    res.status(400).json({ error: 'No registry fields to update.' });
    return;
  }
  await execute(`UPDATE gift_registries SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`, [
    ...values,
    nowSql(),
    registryId,
  ]);
  res.json({ ok: true });
});

galleryGiftsRouter.post('/gifts/registries/:registryId/items', async (req, res) => {
  const registryId = Number(req.params.registryId);
  const eventId = await assertEventId(res, 'gift_registries', registryId, 'gifts.manage', req);
  if (!eventId) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190),
      description: z.string().trim().max(2000).default(''),
      imageUrl: IMAGE_URL.optional().default(''),
      priceRwf: z.number().int().min(0).nullable().default(null),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid gift item.' });
    return;
  }
  const timestamp = nowSql();
  const inserted = await execute(
    `INSERT INTO gift_items
      (registry_id, event_id, name, description, image_url, price_rwf, status, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'available', ?, ?, ?)`,
    [
      registryId,
      eventId,
      parsed.data.name,
      parsed.data.description || null,
      parsed.data.imageUrl || null,
      parsed.data.priceRwf,
      req.authUser!.id,
      timestamp,
      timestamp,
    ],
  );
  res.status(201).json({ item: await queryOne('SELECT * FROM gift_items WHERE id = ?', [inserted.insertId]) });
});

galleryGiftsRouter.patch('/gifts/items/:itemId', async (req, res) => {
  const itemId = Number(req.params.itemId);
  const eventId = await assertEventId(res, 'gift_items', itemId, 'gifts.manage', req);
  if (!eventId) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(190).optional(),
      description: z.string().trim().max(2000).optional(),
      imageUrl: IMAGE_URL.nullable().optional(),
      priceRwf: z.number().int().min(0).nullable().optional(),
      status: z.enum(['available', 'reserved']).optional(),
      reservedByName: z.string().trim().max(120).nullable().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid gift update.' });
    return;
  }
  const mapping: Record<string, string> = {
    name: 'name', description: 'description', imageUrl: 'image_url', priceRwf: 'price_rwf', status: 'status',
  };
  const updates: string[] = [];
  const values: any[] = [];
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined) continue;
    if (key === 'reservedByName') {
      updates.push('reserved_by_name = ?');
      values.push(value);
    } else {
      updates.push(`${mapping[key]} = ?`);
      values.push(value === '' ? null : value);
    }
  }
  if (parsed.data.status === 'available') {
    updates.push('reserved_by_name = NULL', 'reserved_by_user_id = NULL', 'reserved_at = NULL');
  } else if (parsed.data.status === 'reserved') {
    updates.push('reserved_at = ?');
    values.push(nowSql());
  }
  if (!updates.length) {
    res.status(400).json({ error: 'No gift fields to update.' });
    return;
  }
  await execute(`UPDATE gift_items SET ${updates.join(', ')}, updated_at = ? WHERE id = ?`, [
    ...values,
    nowSql(),
    itemId,
  ]);
  res.json({ ok: true });
});

galleryGiftsRouter.delete('/gifts/items/:itemId', async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!(await assertEventId(res, 'gift_items', itemId, 'gifts.manage', req))) return;
  await execute('DELETE FROM gift_items WHERE id = ?', [itemId]);
  res.json({ ok: true });
});
