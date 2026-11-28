import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne } from '../database/db.ts';
import { requireAuth, userHasEventPermission } from '../middleware/rbac.ts';
import { publicRateLimiter } from '../middleware/rateLimit.ts';
import { logActivity } from '../utils/audit.ts';
import { deliverNotification } from '../utils/notifications.ts';
import { slugify } from '../utils/tokens.ts';

export const marketplacePublicRouter = Router();
export const marketplaceRouter = Router();

const providerSchema = z.object({
  categoryId: z.number().int().positive(),
  businessName: z.string().trim().min(3).max(190),
  descriptionEn: z.string().trim().max(5000).default(''),
  descriptionRw: z.string().trim().max(5000).default(''),
  location: z.string().trim().max(190).default(''),
  phone: z.string().trim().max(40).default(''),
  email: z.union([z.string().trim().email().max(190), z.literal('')]).default(''),
  websiteUrl: z.string().trim().max(500).default(''),
  priceFromRwf: z.number().int().min(0).default(0),
  coverImageUrl: z.string().trim().max(500).default(''),
});

function publicProvider(row: any) {
  return {
    id: row.id,
    slug: row.slug,
    businessName: row.business_name,
    categorySlug: row.category_slug,
    categoryNameEn: row.category_name_en,
    categoryNameRw: row.category_name_rw,
    descriptionEn: row.description_en,
    descriptionRw: row.description_rw,
    location: row.location,
    priceFromRwf: row.price_from_rwf,
    coverImageUrl: row.cover_image_url,
    isVerified: Boolean(row.is_verified),
    averageRating: row.average_rating === null ? null : Number(row.average_rating),
    verifiedReviewCount: Number(row.verified_review_count || 0),
  };
}

const PROVIDER_SELECT = `
  SELECT p.*, c.slug AS category_slug, c.name_en AS category_name_en, c.name_rw AS category_name_rw,
    (SELECT AVG(r.rating) FROM provider_reviews r WHERE r.provider_id = p.id AND r.is_verified_customer = 1) AS average_rating,
    (SELECT COUNT(*) FROM provider_reviews r WHERE r.provider_id = p.id AND r.is_verified_customer = 1) AS verified_review_count
  FROM service_providers p
  INNER JOIN service_categories c ON c.id = p.category_id
`;

marketplacePublicRouter.get('/marketplace/categories', publicRateLimiter, async (_req, res) => {
  const categories = await query(
    'SELECT id, slug, name_en, name_rw, description_en, description_rw, icon_name, sort_order FROM service_categories WHERE is_active = 1 ORDER BY sort_order ASC',
    [],
  );
  res.json({ categories });
});

marketplacePublicRouter.get('/marketplace/providers', publicRateLimiter, async (req, res) => {
  const conditions = ["p.status = 'active'"];
  const params: any[] = [];
  if (req.query.category) {
    conditions.push('c.slug = ?');
    params.push(String(req.query.category));
  }
  if (req.query.location) {
    conditions.push('LOWER(COALESCE(p.location, ?)) LIKE ?');
    params.push('', `%${String(req.query.location).toLowerCase()}%`);
  }
  if (req.query.q) {
    const term = `%${String(req.query.q).toLowerCase()}%`;
    conditions.push('(LOWER(p.business_name) LIKE ? OR LOWER(COALESCE(p.description_en, ?)) LIKE ? OR LOWER(COALESCE(p.description_rw, ?)) LIKE ?)');
    params.push(term, '', term, '', term);
  }
  if (req.query.minRating) {
    const rating = Math.min(Math.max(Number(req.query.minRating), 1), 5);
    conditions.push('(SELECT AVG(r.rating) FROM provider_reviews r WHERE r.provider_id = p.id AND r.is_verified_customer = 1) >= ?');
    params.push(rating);
  }
  params.push(100);
  const rows = await query<any>(
    `${PROVIDER_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY p.is_verified DESC, p.id DESC LIMIT ?`,
    params,
  );
  res.json({ providers: rows.map(publicProvider) });
});

marketplacePublicRouter.get('/marketplace/providers/:slug', publicRateLimiter, async (req, res) => {
  const row = await queryOne<any>(`${PROVIDER_SELECT} WHERE p.slug = ? AND p.status = 'active'`, [req.params.slug]);
  if (!row) {
    res.status(404).json({ error: 'Service provider not found.' });
    return;
  }
  const portfolio = await query(
    'SELECT id, image_url, caption, sort_order FROM service_portfolios WHERE provider_id = ? ORDER BY sort_order ASC, id ASC',
    [row.id],
  );
  // Only reviews tied to a provider-confirmed, completed booking are exposed.
  const reviews = await query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.first_name, u.last_name
     FROM provider_reviews r
     INNER JOIN users u ON u.id = r.author_user_id
     INNER JOIN service_bookings b ON b.id = r.booking_id AND b.status = 'completed' AND b.provider_confirmed = 1
     WHERE r.provider_id = ? AND r.is_verified_customer = 1
     ORDER BY r.id DESC`,
    [row.id],
  );
  res.json({ provider: publicProvider(row), portfolio, reviews });
});

// This router is mounted at /api, so a blanket requireAuth() would also guard
// unrelated routers mounted later (reminders, contributions, etc.). Only the
// private marketplace routes need authentication; public ones are registered
// above this line.
marketplaceRouter.use((req, res, next) => {
  if (!req.path.startsWith('/marketplace/')) {
    next();
    return;
  }
  requireAuth(req, res, next);
});

async function assertProviderOwner(req: any, res: any, providerId: number): Promise<any | null> {
  const provider = await queryOne<any>('SELECT * FROM service_providers WHERE id = ?', [providerId]);
  if (!provider) {
    res.status(404).json({ error: 'Service provider not found.' });
    return null;
  }
  if (Number(provider.owner_user_id) !== req.authUser.id && !req.authUser.roles.includes('super_admin')) {
    res.status(403).json({ error: 'You do not manage this provider profile.' });
    return null;
  }
  return provider;
}

marketplaceRouter.get('/marketplace/my-providers', async (req, res) => {
  const rows = await query<any>(
    `${PROVIDER_SELECT} WHERE p.owner_user_id = ? ORDER BY p.id DESC`,
    [req.authUser!.id],
  );
  res.json({ providers: rows.map((row) => ({ ...publicProvider(row), phone: row.phone, email: row.email })) });
});

marketplaceRouter.post('/marketplace/providers', async (req, res) => {
  const parsed = providerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid provider profile.' });
    return;
  }
  const category = await queryOne<{ id: number }>(
    'SELECT id FROM service_categories WHERE id = ? AND is_active = 1',
    [parsed.data.categoryId],
  );
  if (!category) {
    res.status(400).json({ error: 'Choose an active service category.' });
    return;
  }
  const d = parsed.data;
  const slug = `${slugify(d.businessName)}-${Date.now().toString(36)}`;
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO service_providers
      (owner_user_id, organization_id, category_id, slug, business_name, description_en, description_rw, location,
       phone, email, website_url, price_from_rwf, cover_image_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.authUser!.id, req.authUser!.organizationId || null, d.categoryId, slug, d.businessName,
      d.descriptionEn || null, d.descriptionRw || null, d.location || null, d.phone || null, d.email || null,
      d.websiteUrl || null, d.priceFromRwf, d.coverImageUrl || null, timestamp, timestamp,
    ],
  );
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'marketplace.provider_created',
    entityType: 'service_provider',
    entityId: ins.insertId,
    details: { categoryId: d.categoryId },
    ipAddress: req.ip,
  });
  res.status(201).json({ provider: await queryOne('SELECT * FROM service_providers WHERE id = ?', [ins.insertId]) });
});

marketplaceRouter.put('/marketplace/providers/:id', async (req, res) => {
  const providerId = Number(req.params.id);
  if (!(await assertProviderOwner(req, res, providerId))) return;
  const parsed = providerSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid provider update.' });
    return;
  }
  const mapping: Record<string, string> = {
    categoryId: 'category_id', businessName: 'business_name', descriptionEn: 'description_en',
    descriptionRw: 'description_rw', location: 'location', phone: 'phone', email: 'email',
    websiteUrl: 'website_url', priceFromRwf: 'price_from_rwf', coverImageUrl: 'cover_image_url',
  };
  const entries = Object.entries(parsed.data).filter(([, value]) => value !== undefined);
  if (!entries.length) {
    res.status(400).json({ error: 'No provider fields to update.' });
    return;
  }
  await execute(
    `UPDATE service_providers SET ${entries.map(([key]) => `${mapping[key]} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    [...entries.map(([, value]) => value), nowSql(), providerId],
  );
  res.json({ provider: await queryOne('SELECT * FROM service_providers WHERE id = ?', [providerId]) });
});

marketplaceRouter.post('/marketplace/providers/:id/portfolio', async (req, res) => {
  const providerId = Number(req.params.id);
  if (!(await assertProviderOwner(req, res, providerId))) return;
  const parsed = z.object({
    imageUrl: z.string().trim().min(1).max(500).refine(
      (value) => value.startsWith('/uploads/') || /^https?:\/\//i.test(value),
      { message: 'Use an uploaded image path or an http(s) image URL.' },
    ),
    caption: z.string().trim().max(300).default(''),
    sortOrder: z.number().int().min(0).default(0),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid portfolio item.' });
    return;
  }
  const ins = await execute(
    'INSERT INTO service_portfolios (provider_id, image_url, caption, sort_order) VALUES (?, ?, ?, ?)',
    [providerId, parsed.data.imageUrl, parsed.data.caption || null, parsed.data.sortOrder],
  );
  res.status(201).json({ item: await queryOne('SELECT * FROM service_portfolios WHERE id = ?', [ins.insertId]) });
});

marketplaceRouter.post('/marketplace/providers/:id/contact', async (req, res) => {
  const providerId = Number(req.params.id);
  const provider = await queryOne<any>(
    'SELECT id, owner_user_id, business_name FROM service_providers WHERE id = ? AND status = ?',
    [providerId, 'active'],
  );
  if (!provider) {
    res.status(404).json({ error: 'Service provider not found.' });
    return;
  }
  if (Number(provider.owner_user_id) === req.authUser!.id) {
    res.status(400).json({ error: 'You cannot contact your own provider profile.' });
    return;
  }
  const parsed = z.object({
    message: z.string().trim().min(5).max(2000),
    eventId: z.number().int().positive().nullable().default(null),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please write a short message.' });
    return;
  }
  if (parsed.data.eventId && !(await userHasEventPermission(req.authUser!, parsed.data.eventId, 'events.edit'))) {
    res.status(403).json({ error: 'You do not have access to this event.' });
    return;
  }
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO service_bookings (provider_id, organizer_user_id, event_id, message, status, provider_confirmed, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'requested', 0, ?, ?)`,
    [providerId, req.authUser!.id, parsed.data.eventId, parsed.data.message, timestamp, timestamp],
  );
  await deliverNotification({
    userId: Number(provider.owner_user_id),
    organizationId: req.authUser!.organizationId,
    type: 'system',
    title: 'New service enquiry',
    message: `An organizer contacted ${provider.business_name} about your services.`,
    linkUrl: '/dashboard/marketplace',
  });
  res.status(201).json({ booking: await queryOne('SELECT * FROM service_bookings WHERE id = ?', [ins.insertId]) });
});

marketplaceRouter.get('/marketplace/bookings', async (req, res) => {
  const rows = await query<any>(
    `SELECT b.*, p.business_name, p.slug AS provider_slug, p.phone AS provider_phone, p.email AS provider_email,
      o.first_name AS organizer_first_name, o.last_name AS organizer_last_name
     FROM service_bookings b
     INNER JOIN service_providers p ON p.id = b.provider_id
     INNER JOIN users o ON o.id = b.organizer_user_id
     WHERE b.organizer_user_id = ? OR p.owner_user_id = ?
     ORDER BY b.id DESC`,
    [req.authUser!.id, req.authUser!.id],
  );
  const bookings = rows.map((row) => {
    const isProvider = Number(row.organizer_user_id) !== req.authUser!.id;
    const revealContact = row.status === 'confirmed' || row.status === 'completed';
    return {
      id: row.id,
      providerId: row.provider_id,
      providerSlug: row.provider_slug,
      businessName: row.business_name,
      organizerName: `${row.organizer_first_name} ${row.organizer_last_name}`,
      message: row.message,
      status: row.status,
      providerConfirmed: Boolean(row.provider_confirmed),
      createdAt: row.created_at,
      contact: isProvider || revealContact ? { phone: row.provider_phone, email: row.provider_email } : null,
      canReview: !isProvider && row.status === 'completed' && Boolean(row.provider_confirmed),
    };
  });
  res.json({ bookings });
});

marketplaceRouter.patch('/marketplace/bookings/:id', async (req, res) => {
  const bookingId = Number(req.params.id);
  const booking = await queryOne<any>(
    `SELECT b.*, p.owner_user_id FROM service_bookings b
     INNER JOIN service_providers p ON p.id = b.provider_id WHERE b.id = ?`,
    [bookingId],
  );
  if (!booking) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  if (Number(booking.owner_user_id) !== req.authUser!.id) {
    res.status(403).json({ error: 'Only the service provider can update this enquiry.' });
    return;
  }
  const parsed = z.object({ status: z.enum(['confirmed', 'completed', 'cancelled']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid booking status.' });
    return;
  }
  await execute(
    'UPDATE service_bookings SET status = ?, provider_confirmed = 1, completed_at = ?, updated_at = ? WHERE id = ?',
    [parsed.data.status, parsed.data.status === 'completed' ? nowSql() : null, nowSql(), bookingId],
  );
  await deliverNotification({
    userId: Number(booking.organizer_user_id),
    type: 'system',
    title: `Enquiry ${parsed.data.status}`,
    message: `Your enquiry with a service provider was marked ${parsed.data.status}.`,
    linkUrl: '/dashboard/marketplace',
  });
  res.json({ ok: true });
});

marketplaceRouter.post('/marketplace/providers/:id/reviews', async (req, res) => {
  const providerId = Number(req.params.id);
  const provider = await queryOne<any>('SELECT id, owner_user_id FROM service_providers WHERE id = ?', [providerId]);
  if (!provider) {
    res.status(404).json({ error: 'Service provider not found.' });
    return;
  }
  if (Number(provider.owner_user_id) === req.authUser!.id) {
    res.status(403).json({ error: 'You cannot review your own service.' });
    return;
  }
  const parsed = z.object({
    bookingId: z.number().int().positive(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(5).max(2000),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review.' });
    return;
  }
  const booking = await queryOne<any>(
    `SELECT * FROM service_bookings
     WHERE id = ? AND provider_id = ? AND organizer_user_id = ? AND status = ? AND provider_confirmed = 1`,
    [parsed.data.bookingId, providerId, req.authUser!.id, 'completed'],
  );
  if (!booking) {
    res.status(403).json({ error: 'Only a verified customer with a completed booking can review this provider.' });
    return;
  }
  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM provider_reviews WHERE booking_id = ?',
    [parsed.data.bookingId],
  );
  if (existing) {
    res.status(409).json({ error: 'This booking has already been reviewed.' });
    return;
  }
  const timestamp = nowSql();
  const ins = await execute(
    `INSERT INTO provider_reviews (provider_id, author_user_id, booking_id, rating, comment, is_verified_customer, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    [providerId, req.authUser!.id, parsed.data.bookingId, parsed.data.rating, parsed.data.comment, timestamp, timestamp],
  );
  res.status(201).json({
    review: { id: ins.insertId, rating: parsed.data.rating, comment: parsed.data.comment, isVerifiedCustomer: true },
  });
});

export default marketplaceRouter;
