import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { requireRole } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import { imageUpload, removeUploadedFile, verifyUploadedImage } from '../middleware/upload.ts';
import { getTemplateById } from '../utils/templateQueries.ts';
import { getStructuredCategories } from '../utils/categoryQueries.ts';
import { syncCategoryTranslation } from '../utils/categoryTranslations.ts';
import { slugify } from '../utils/tokens.ts';

const router = Router();
router.use(requireRole('super_admin'));

router.get('/overview', async (_req, res) => {
  const stats = await queryOne<any>(
    `SELECT
      (SELECT COUNT(*) FROM users) AS totalUsers,
      (SELECT COUNT(*) FROM organizations) AS totalOrganizations,
      (SELECT COUNT(*) FROM events) AS totalEvents,
      (SELECT COUNT(*) FROM invitations) AS totalInvitations,
      (SELECT COUNT(*) FROM templates WHERE is_active = 1) AS activeTemplates,
      (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'successful') AS totalRevenueRwf`,
  );
  const recentLogs = await query(
    `SELECT a.*, u.email AS user_email
     FROM activity_logs a
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.id DESC LIMIT 15`,
  );
  res.json({ stats, recentLogs });
});

router.get('/users', async (_req, res) => {
  const users = await query(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.country, u.status, u.last_login_at, u.created_at,
      GROUP_CONCAT(r.name) AS roles
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     GROUP BY u.id
     ORDER BY u.id DESC`,
  );
  res.json({ users });
});

router.patch('/users/:id/status', async (req, res) => {
  const userId = Number(req.params.id);
  const schema = z.object({ status: z.enum(['active', 'suspended']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  if (userId === req.authUser!.id && parsed.data.status === 'suspended') {
    res.status(400).json({ error: 'You cannot suspend your own Super Admin account.' });
    return;
  }

  await execute('UPDATE users SET status = ?, updated_at = ? WHERE id = ?', [
    parsed.data.status,
    nowSql(),
    userId,
  ]);
  await logActivity({
    userId: req.authUser!.id,
    action: `admin.user_${parsed.data.status}`,
    entityType: 'user',
    entityId: userId,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.get('/organizers', async (_req, res) => {
  const organizers = await query(
    `SELECT o.*, u.first_name, u.last_name, u.email AS owner_email,
      (SELECT COUNT(*) FROM events e WHERE e.organization_id = o.id) AS event_count,
      (SELECT sp.name_en FROM subscriptions s INNER JOIN subscription_plans sp ON sp.id = s.plan_id WHERE s.organization_id = o.id ORDER BY s.id DESC LIMIT 1) AS plan_name
     FROM organizations o
     INNER JOIN users u ON u.id = o.owner_user_id
     ORDER BY o.id DESC`,
  );
  res.json({ organizers });
});

router.get('/events', async (_req, res) => {
  const events = await query(
    `SELECT e.*, o.name AS organization_name,
      (SELECT COUNT(*) FROM guests g WHERE g.event_id = e.id) AS guest_count
     FROM events e
     INNER JOIN organizations o ON o.id = e.organization_id
     ORDER BY e.id DESC`,
  );
  res.json({ events });
});

router.get('/templates', async (_req, res) => {
  const templates = await query('SELECT * FROM templates ORDER BY id ASC');
  res.json({ templates });
});

router.post('/templates', async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(150),
    categorySlug: z.string().trim().min(2),
    descriptionEn: z.string().trim().min(5),
    descriptionRw: z.string().trim().min(5),
    primaryColor: z.string().trim().default('#172554'),
    secondaryColor: z.string().trim().default('#D4AF37'),
    backgroundColor: z.string().trim().default('#FAF9F6'),
    textColor: z.string().trim().default('#1F2937'),
    fontHeading: z.string().trim().default('Cormorant Garamond'),
    fontBody: z.string().trim().default('Plus Jakarta Sans'),
    tier: z.enum(['free', 'premium']).default('free'),
    previewImageUrl: z.string().trim().nullable().optional(),
    collectionSlug: z.string().trim().nullable().optional(),
    style: z.string().trim().default('classic'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data' });
    return;
  }
  const d = parsed.data;
  const slug = `${slugify(d.name)}-${Date.now().toString(36)}`;
  const defaultLayout = {
    motif: 'royal_seal',
    frameStyle: 'double-gold',
    alignment: 'center',
    headerKicker: 'SPECIAL INVITATION',
    headerKickerRw: 'UBUTUMIRE BWIHARIYE',
    defaultHeadline: d.name,
    defaultSubheadline: 'Warmly invites you',
    defaultBody: d.descriptionEn,
    accentShape: 'wax-seal',
    elements: [
      { id: 'el-kicker', type: 'text', label: 'Kicker', text: 'SPECIAL INVITATION', x: 10, y: 14, width: 80, fontSize: 11, fontWeight: '600', fontFamily: d.fontBody, color: d.secondaryColor, align: 'center' },
      { id: 'el-title', type: 'text', label: 'Title', text: d.name, x: 10, y: 26, width: 80, fontSize: 36, fontWeight: '600', fontFamily: d.fontHeading, color: d.primaryColor, align: 'center' },
      { id: 'el-body', type: 'text', label: 'Message', text: d.descriptionEn, x: 12, y: 48, width: 76, fontSize: 14, fontWeight: '400', fontFamily: d.fontBody, color: d.textColor, align: 'center' },
    ],
  };

  const r = await execute(
    `INSERT INTO templates (slug, name, category_slug, description_en, description_rw, preview_image_url, primary_color, secondary_color, background_color, text_color, font_heading, font_body, tier, layout_config_json, collection_slug, style, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      slug,
      d.name,
      d.categorySlug,
      d.descriptionEn,
      d.descriptionRw,
      d.previewImageUrl ?? null,
      d.primaryColor,
      d.secondaryColor,
      d.backgroundColor,
      d.textColor,
      d.fontHeading,
      d.fontBody,
      d.tier,
      JSON.stringify(defaultLayout),
      d.collectionSlug ?? null,
      d.style,
    ],
  );
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.template_created',
    entityType: 'template',
    entityId: r.insertId,
    ipAddress: req.ip,
  });
  const template = await queryOne('SELECT * FROM templates WHERE id = ?', [r.insertId]);
  res.status(201).json({ template });
});

router.patch('/templates/:id/toggle', async (req, res) => {
  const id = Number(req.params.id);
  const tpl = await queryOne<{ is_active: number }>('SELECT is_active FROM templates WHERE id = ?', [id]);
  if (!tpl) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  const next = tpl.is_active ? 0 : 1;
  await execute('UPDATE templates SET is_active = ?, updated_at = ? WHERE id = ?', [next, nowSql(), id]);
  await logActivity({
    userId: req.authUser!.id,
    action: next ? 'admin.template_activated' : 'admin.template_deactivated',
    entityType: 'template',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ isActive: Boolean(next) });
});

router.get('/collections', async (_req, res) => {
  const collections = await query('SELECT * FROM template_collections ORDER BY sort_order ASC');
  res.json({ collections });
});

/** Uploads an administrator-authored template preview image (no organization required). */
router.post('/templates/preview-upload', imageUpload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please choose a JPG, PNG, or WebP image.' });
    return;
  }
  const invalidReason = verifyUploadedImage(req.file.path, req.file.mimetype);
  if (invalidReason) {
    removeUploadedFile(req.file.path);
    res.status(400).json({ error: invalidReason });
    return;
  }
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.template_preview_uploaded',
    entityType: 'media',
    entityId: null,
    details: { filename: req.file.filename, sizeBytes: req.file.size, mimeType: req.file.mimetype },
    ipAddress: req.ip,
  });
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

router.get('/templates/:id', async (req, res) => {
  const template = await getTemplateById(Number(req.params.id));
  if (!template) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  const translations = await query(
    'SELECT * FROM template_translations WHERE template_id = ? ORDER BY language',
    [template.id],
  );
  const categories = await query(
    'SELECT category_slug, is_primary FROM template_categories WHERE template_id = ?',
    [template.id],
  );
  res.json({
    template: {
      ...template,
      translations: translations.map((t: any) => ({ ...t, customText: JSON.parse(t.custom_text_json || '{}') })),
      categories,
    },
  });
});

router.put('/templates/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await getTemplateById(id);
  if (!existing) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    categorySlug: z.string().trim().min(2).optional(),
    descriptionEn: z.string().trim().min(5).optional(),
    descriptionRw: z.string().trim().min(5).optional(),
    primaryColor: z.string().trim().optional(),
    secondaryColor: z.string().trim().optional(),
    backgroundColor: z.string().trim().optional(),
    textColor: z.string().trim().optional(),
    fontHeading: z.string().trim().optional(),
    fontBody: z.string().trim().optional(),
    tier: z.enum(['free', 'premium']).optional(),
    previewImageUrl: z.string().trim().nullable().optional(),
    collectionSlug: z.string().trim().nullable().optional(),
    style: z.string().trim().optional(),
    layoutConfig: z.record(z.string(), z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data' });
    return;
  }
  const d = parsed.data;
  await execute(
    `UPDATE templates SET
       name = ?, category_slug = ?, description_en = ?, description_rw = ?,
       preview_image_url = ?, primary_color = ?, secondary_color = ?, background_color = ?,
       text_color = ?, font_heading = ?, font_body = ?, tier = ?, collection_slug = ?, style = ?,
       layout_config_json = ?, updated_by = ?, updated_at = ?
     WHERE id = ?`,
    [
      d.name ?? existing.name,
      d.categorySlug ?? existing.category_slug,
      d.descriptionEn ?? existing.description_en,
      d.descriptionRw ?? existing.description_rw,
      d.previewImageUrl === undefined ? existing.preview_image_url : d.previewImageUrl,
      d.primaryColor ?? existing.primary_color,
      d.secondaryColor ?? existing.secondary_color,
      d.backgroundColor ?? existing.background_color,
      d.textColor ?? existing.text_color,
      d.fontHeading ?? existing.font_heading,
      d.fontBody ?? existing.font_body,
      d.tier ?? existing.tier,
      d.collectionSlug === undefined ? existing.collection_slug : d.collectionSlug,
      d.style ?? existing.style,
      d.layoutConfig ? JSON.stringify(d.layoutConfig) : existing.layout_config_json,
      req.authUser!.id,
      nowSql(),
      id,
    ],
  );
  if (d.categorySlug) {
    const link = await queryOne<{ id: number }>(
      'SELECT id FROM template_categories WHERE template_id = ? AND category_slug = ?',
      [id, d.categorySlug],
    );
    if (!link) {
      await execute('INSERT INTO template_categories (template_id, category_slug, is_primary) VALUES (?, ?, 1)', [
        id,
        d.categorySlug,
      ]);
    }
  }
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.template_updated',
    entityType: 'template',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ template: await getTemplateById(id) });
});

router.patch('/templates/:id/publish', async (req, res) => {
  const id = Number(req.params.id);
  const template = await queryOne<{ id: number }>('SELECT id FROM templates WHERE id = ?', [id]);
  if (!template) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  await execute('UPDATE templates SET is_active = 1, updated_by = ?, updated_at = ? WHERE id = ?', [
    req.authUser!.id,
    nowSql(),
    id,
  ]);
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.template_published',
    entityType: 'template',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ isActive: true });
});

router.patch('/templates/:id/deactivate', async (req, res) => {
  const id = Number(req.params.id);
  const template = await queryOne<{ id: number }>('SELECT id FROM templates WHERE id = ?', [id]);
  if (!template) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  await execute('UPDATE templates SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ?', [
    req.authUser!.id,
    nowSql(),
    id,
  ]);
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.template_deactivated',
    entityType: 'template',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ isActive: false });
});

/** Custom-language text for a template (English, Kinyarwanda or any other language). */
router.put('/templates/:id/translations', async (req, res) => {
  const id = Number(req.params.id);
  const template = await queryOne<{ id: number }>('SELECT id FROM templates WHERE id = ?', [id]);
  if (!template) {
    res.status(404).json({ error: 'Template not found' });
    return;
  }
  const parsed = z
    .object({
      translations: z
        .array(
          z.object({
            language: z.string().trim().min(2).max(20),
            name: z.string().trim().min(1).max(150),
            description: z.string().trim().default(''),
            customText: z.record(z.string(), z.string()).optional().default({}),
          }),
        )
        .min(1),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid translations payload' });
    return;
  }
  for (const translation of parsed.data.translations) {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM template_translations WHERE template_id = ? AND language = ?',
      [id, translation.language],
    );
    if (existing) {
      await execute(
        `UPDATE template_translations SET name = ?, description = ?, custom_text_json = ?, updated_at = ?
         WHERE id = ?`,
        [translation.name, translation.description, JSON.stringify(translation.customText), nowSql(), existing.id],
      );
    } else {
      await execute(
        `INSERT INTO template_translations (template_id, language, name, description, custom_text_json)
         VALUES (?, ?, ?, ?, ?)`,
        [id, translation.language, translation.name, translation.description, JSON.stringify(translation.customText)],
      );
    }
  }
  res.json({ ok: true });
});

router.get('/categories', async (req, res) => {
  const { q = '' } = req.query as Record<string, string>;
  const categories = await getStructuredCategories({
    includeInactive: true,
    includeUnapproved: true,
    search: q,
  });
  res.json({ categories });
});

router.post('/categories', async (req, res) => {
  const schema = z.object({
    nameEn: z.string().trim().min(2).max(150),
    nameRw: z.string().trim().min(2).max(150),
    descriptionEn: z.string().trim().max(1000).optional().default(''),
    descriptionRw: z.string().trim().max(1000).optional().default(''),
    iconName: z.string().trim().max(64).optional().default('Sparkles'),
    imageUrl: z.string().trim().max(500).nullable().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category payload' });
    return;
  }

  const d = parsed.data;
  const slug = `${slugify(d.nameEn)}-${Date.now().toString(36)}`;
  const maxOrderRow = await queryOne<{ max_order: number }>('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM event_categories');
  const nextOrder = d.sortOrder ?? Number(maxOrderRow?.max_order || 0) + 1;

  const catId = await withTransaction(async () => {
    const r = await execute(
      `INSERT INTO event_categories
        (slug, name_en, name_rw, description_en, description_rw, icon_name, image_url, is_custom, review_status, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'approved', 1, ?)`,
      [slug, d.nameEn, d.nameRw, d.descriptionEn, d.descriptionRw, d.iconName, d.imageUrl ?? null, nextOrder],
    );
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: r.insertId,
      languageCode: 'en',
      name: d.nameEn,
      description: d.descriptionEn,
    });
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: r.insertId,
      languageCode: 'rw',
      name: d.nameRw,
      description: d.descriptionRw,
    });
    return r.insertId;
  });

  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.category_created',
    entityType: 'event_category',
    entityId: catId,
    ipAddress: req.ip,
  });

  const all = await getStructuredCategories({ includeInactive: true, includeUnapproved: true });
  const category = all.find((c) => c.id === catId);
  res.status(201).json({ category });
});

router.patch('/categories/reorder', async (req, res) => {
  const schema = z.object({
    orderedIds: z.array(z.number().int().positive()).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid orderedIds payload' });
    return;
  }

  const now = nowSql();
  await withTransaction(async () => {
    for (let i = 0; i < parsed.data.orderedIds.length; i++) {
      await execute('UPDATE event_categories SET sort_order = ?, updated_at = ? WHERE id = ?', [
        i + 1,
        now,
        parsed.data.orderedIds[i],
      ]);
    }
  });

  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.categories_reordered',
    entityType: 'event_category',
    details: { count: parsed.data.orderedIds.length },
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

router.put('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne<any>('SELECT * FROM event_categories WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  const schema = z.object({
    nameEn: z.string().trim().min(2).max(150).optional(),
    nameRw: z.string().trim().min(2).max(150).optional(),
    descriptionEn: z.string().trim().max(1000).nullable().optional(),
    descriptionRw: z.string().trim().max(1000).nullable().optional(),
    iconName: z.string().trim().max(64).optional(),
    imageUrl: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    reviewStatus: z.enum(['approved', 'pending', 'rejected']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category update payload' });
    return;
  }

  const d = parsed.data;
  const nextNameEn = d.nameEn ?? existing.name_en;
  const nextNameRw = d.nameRw ?? existing.name_rw;
  const nextDescEn = d.descriptionEn !== undefined ? d.descriptionEn : existing.description_en;
  const nextDescRw = d.descriptionRw !== undefined ? d.descriptionRw : existing.description_rw;
  const nextIcon = d.iconName ?? existing.icon_name;
  const nextImage = d.imageUrl !== undefined ? d.imageUrl : existing.image_url;
  const nextActive = d.isActive !== undefined ? (d.isActive ? 1 : 0) : existing.is_active;
  const nextSort = d.sortOrder !== undefined ? d.sortOrder : existing.sort_order;
  const nextReview = d.reviewStatus ?? existing.review_status;

  await withTransaction(async () => {
    await execute(
      `UPDATE event_categories
       SET name_en = ?, name_rw = ?, description_en = ?, description_rw = ?, icon_name = ?, image_url = ?,
           is_active = ?, sort_order = ?, review_status = ?, updated_at = ?
       WHERE id = ?`,
      [nextNameEn, nextNameRw, nextDescEn, nextDescRw, nextIcon, nextImage, nextActive, nextSort, nextReview, nowSql(), id],
    );
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: id,
      languageCode: 'en',
      name: nextNameEn,
      description: nextDescEn,
    });
    await syncCategoryTranslation({
      entityType: 'category',
      categoryId: id,
      languageCode: 'rw',
      name: nextNameRw,
      description: nextDescRw,
    });
  });

  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.category_updated',
    entityType: 'event_category',
    entityId: id,
    details: { isActive: Boolean(nextActive), reviewStatus: nextReview },
    ipAddress: req.ip,
  });

  const all = await getStructuredCategories({ includeInactive: true, includeUnapproved: true });
  const category = all.find((c) => c.id === id);
  res.json({ category });
});

router.delete('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne<any>('SELECT * FROM event_categories WHERE id = ?', [id]);
  if (!existing) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  const directEvents = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM events WHERE category_id = ?', [id]);
  const subEvents = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM events e
     INNER JOIN event_subcategories s ON s.id = e.subcategory_id
     WHERE s.category_id = ?`,
    [id],
  );
  const totalLinked = Number(directEvents?.cnt || 0) + Number(subEvents?.cnt || 0);
  if (totalLinked > 0) {
    res.status(409).json({
      error: `Cannot delete this category because ${totalLinked} existing event(s) reference it. Deactivate it instead to preserve event history.`,
    });
    return;
  }

  await execute('DELETE FROM event_categories WHERE id = ?', [id]);
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.category_deleted',
    entityType: 'event_category',
    entityId: id,
    details: { slug: existing.slug },
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

router.post('/categories/:id/subcategories', async (req, res) => {
  const categoryId = Number(req.params.id);
  const parent = await queryOne<{ id: number }>('SELECT id FROM event_categories WHERE id = ?', [categoryId]);
  if (!parent) {
    res.status(404).json({ error: 'Parent category not found' });
    return;
  }

  const schema = z.object({
    nameEn: z.string().trim().min(2).max(160),
    nameRw: z.string().trim().min(2).max(160),
    descriptionEn: z.string().trim().max(1000).optional().default(''),
    descriptionRw: z.string().trim().max(1000).optional().default(''),
    iconName: z.string().trim().max(64).optional().default('Sparkles'),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subcategory payload' });
    return;
  }

  const d = parsed.data;
  const slug = `${slugify(d.nameEn)}-${Date.now().toString(36)}`;
  const maxOrderRow = await queryOne<{ max_order: number }>(
    'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM event_subcategories WHERE category_id = ?',
    [categoryId],
  );
  const nextOrder = d.sortOrder ?? Number(maxOrderRow?.max_order || 0) + 1;

  const subId = await withTransaction(async () => {
    const r = await execute(
      `INSERT INTO event_subcategories
        (category_id, slug, name_en, name_rw, description_en, description_rw, icon_name, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [categoryId, slug, d.nameEn, d.nameRw, d.descriptionEn, d.descriptionRw, d.iconName, nextOrder],
    );
    await syncCategoryTranslation({
      entityType: 'subcategory',
      subcategoryId: r.insertId,
      languageCode: 'en',
      name: d.nameEn,
      description: d.descriptionEn,
    });
    await syncCategoryTranslation({
      entityType: 'subcategory',
      subcategoryId: r.insertId,
      languageCode: 'rw',
      name: d.nameRw,
      description: d.descriptionRw,
    });
    return r.insertId;
  });

  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.subcategory_created',
    entityType: 'event_subcategory',
    entityId: subId,
    details: { categoryId, nameEn: d.nameEn },
    ipAddress: req.ip,
  });

  const sub = await queryOne('SELECT * FROM event_subcategories WHERE id = ?', [subId]);
  res.status(201).json({ subcategory: sub });
});

router.patch('/categories/:id/subcategories/reorder', async (req, res) => {
  const categoryId = Number(req.params.id);
  const schema = z.object({ orderedIds: z.array(z.number().int().positive()).min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid orderedIds payload' });
    return;
  }

  const now = nowSql();
  await withTransaction(async () => {
    for (let i = 0; i < parsed.data.orderedIds.length; i++) {
      await execute(
        'UPDATE event_subcategories SET sort_order = ?, updated_at = ? WHERE id = ? AND category_id = ?',
        [i + 1, now, parsed.data.orderedIds[i], categoryId],
      );
    }
  });
  res.json({ ok: true });
});

router.put('/subcategories/:subId', async (req, res) => {
  const subId = Number(req.params.subId);
  const existing = await queryOne<any>('SELECT * FROM event_subcategories WHERE id = ?', [subId]);
  if (!existing) {
    res.status(404).json({ error: 'Subcategory not found' });
    return;
  }

  const schema = z.object({
    nameEn: z.string().trim().min(2).max(160).optional(),
    nameRw: z.string().trim().min(2).max(160).optional(),
    descriptionEn: z.string().trim().max(1000).nullable().optional(),
    descriptionRw: z.string().trim().max(1000).nullable().optional(),
    iconName: z.string().trim().max(64).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subcategory payload' });
    return;
  }

  const d = parsed.data;
  const nextNameEn = d.nameEn ?? existing.name_en;
  const nextNameRw = d.nameRw ?? existing.name_rw;
  const nextDescEn = d.descriptionEn !== undefined ? d.descriptionEn : existing.description_en;
  const nextDescRw = d.descriptionRw !== undefined ? d.descriptionRw : existing.description_rw;
  const nextIcon = d.iconName ?? existing.icon_name;
  const nextActive = d.isActive !== undefined ? (d.isActive ? 1 : 0) : existing.is_active;
  const nextSort = d.sortOrder !== undefined ? d.sortOrder : existing.sort_order;

  await withTransaction(async () => {
    await execute(
      `UPDATE event_subcategories
       SET name_en = ?, name_rw = ?, description_en = ?, description_rw = ?, icon_name = ?, is_active = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`,
      [nextNameEn, nextNameRw, nextDescEn, nextDescRw, nextIcon, nextActive, nextSort, nowSql(), subId],
    );
    await syncCategoryTranslation({
      entityType: 'subcategory',
      subcategoryId: subId,
      languageCode: 'en',
      name: nextNameEn,
      description: nextDescEn,
    });
    await syncCategoryTranslation({
      entityType: 'subcategory',
      subcategoryId: subId,
      languageCode: 'rw',
      name: nextNameRw,
      description: nextDescRw,
    });
  });

  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.subcategory_updated',
    entityType: 'event_subcategory',
    entityId: subId,
    ipAddress: req.ip,
  });

  const sub = await queryOne('SELECT * FROM event_subcategories WHERE id = ?', [subId]);
  res.json({ subcategory: sub });
});

router.delete('/subcategories/:subId', async (req, res) => {
  const subId = Number(req.params.subId);
  const existing = await queryOne<any>('SELECT * FROM event_subcategories WHERE id = ?', [subId]);
  if (!existing) {
    res.status(404).json({ error: 'Subcategory not found' });
    return;
  }

  const linked = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM events WHERE subcategory_id = ?', [subId]);
  if (Number(linked?.cnt || 0) > 0) {
    res.status(409).json({
      error: `Cannot delete this subcategory because ${linked?.cnt} existing event(s) reference it. Deactivate it instead to preserve event history.`,
    });
    return;
  }

  await execute('DELETE FROM event_subcategories WHERE id = ?', [subId]);
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.subcategory_deleted',
    entityType: 'event_subcategory',
    entityId: subId,
    ipAddress: req.ip,
  });

  res.json({ ok: true });
});

router.get('/plans', async (_req, res) => {
  const plans = await query('SELECT * FROM subscription_plans ORDER BY sort_order ASC');
  res.json({ plans });
});

router.put('/plans/:id', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    nameEn: z.string().trim().min(2),
    nameRw: z.string().trim().min(2),
    priceRwf: z.number().int().min(0),
    durationDays: z.number().int().min(1),
    eventLimit: z.number().int().min(1),
    invitationLimit: z.number().int().min(1),
    storageLimitMb: z.number().int().min(1),
    teamMemberLimit: z.number().int().min(1),
    isActive: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subscription plan payload' });
    return;
  }
  const d = parsed.data;
  await execute(
    `UPDATE subscription_plans SET name_en = ?, name_rw = ?, price_rwf = ?, duration_days = ?, event_limit = ?, invitation_limit = ?, storage_limit_mb = ?, team_member_limit = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
    [d.nameEn, d.nameRw, d.priceRwf, d.durationDays, d.eventLimit, d.invitationLimit, d.storageLimitMb, d.teamMemberLimit, d.isActive ? 1 : 0, nowSql(), id],
  );
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.plan_updated',
    entityType: 'subscription_plan',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.get('/payments', async (_req, res) => {
  const payments = await query(
    `SELECT p.*, o.name AS organization_name, e.title AS event_title
     FROM payments p
     LEFT JOIN organizations o ON o.id = p.organization_id
     LEFT JOIN events e ON e.id = p.event_id
     ORDER BY p.id DESC`,
  );
  res.json({ payments });
});

router.patch('/payments/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ status: z.enum(['successful', 'failed', 'cancelled', 'refunded']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment status' });
    return;
  }
  const payment = await queryOne<any>('SELECT * FROM payments WHERE id = ?', [id]);
  if (!payment) {
    res.status(404).json({ error: 'Payment not found' });
    return;
  }
  const now = nowSql();
  await execute('UPDATE payments SET status = ?, verified_at = ?, updated_at = ? WHERE id = ?', [
    parsed.data.status,
    now,
    now,
    id,
  ]);
  if (payment.purpose === 'subscription' && payment.subscription_id && parsed.data.status === 'successful') {
    await execute("UPDATE subscriptions SET status = 'cancelled' WHERE organization_id = ? AND status = 'active' AND id != ?", [
      payment.organization_id,
      payment.subscription_id,
    ]);
    await execute("UPDATE subscriptions SET status = 'active', updated_at = ? WHERE id = ?", [
      now,
      payment.subscription_id,
    ]);
  } else if (payment.purpose === 'contribution') {
    await execute('UPDATE contributions SET status = ?, updated_at = ? WHERE payment_id = ?', [
      parsed.data.status,
      now,
      id,
    ]);
  }
  await logActivity({
    userId: req.authUser!.id,
    action: `admin.payment_${parsed.data.status}`,
    entityType: 'payment',
    entityId: id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

router.get('/activity-logs', async (_req, res) => {
  const logs = await query(
    `SELECT a.*, u.email AS user_email
     FROM activity_logs a
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.id DESC LIMIT 100`,
  );
  res.json({ logs });
});

router.get('/settings', async (_req, res) => {
  const settings = await query('SELECT * FROM platform_settings ORDER BY setting_key ASC');
  res.json({ settings });
});

router.put('/settings', async (req, res) => {
  const schema = z.object({
    settings: z.record(z.string(), z.string()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload' });
    return;
  }
  const now = nowSql();
  for (const [key, value] of Object.entries(parsed.data.settings)) {
    await execute(
      'UPDATE platform_settings SET setting_value = ?, updated_by = ?, updated_at = ? WHERE setting_key = ?',
      [value, req.authUser!.id, now, key],
    );
  }
  await logActivity({
    userId: req.authUser!.id,
    action: 'admin.settings_updated',
    entityType: 'platform_settings',
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

export default router;
