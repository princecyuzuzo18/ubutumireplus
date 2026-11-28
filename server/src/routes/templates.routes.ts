import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../database/db.ts';
import { requireAuth } from '../middleware/rbac.ts';
import { getTemplateById, listTemplates } from '../utils/templateQueries.ts';
import { elementsToFrames, frameLibrary, normalizeFrames } from '../../../shared/templateFrames.ts';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const q = req.query as Record<string, string>;
  const templates = await listTemplates({
    search: q.search || '',
    category: q.category || '',
    tier: q.tier || '',
    color: q.color || '',
    style: q.style || '',
    collection: q.collection || '',
    sort: q.sort || 'default',
    userId: req.authUser!.id,
  });
  res.json({ templates });
});

router.get('/:id', async (req, res) => {
  const template = await getTemplateById(Number(req.params.id));
  if (!template || !template.is_active) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  const translations = await query(
    'SELECT language, name, description, custom_text_json FROM template_translations WHERE template_id = ?',
    [template.id],
  );
  const frames = Array.isArray(template.layout_config?.frames) && template.layout_config.frames.length
    ? normalizeFrames(template.layout_config.frames)
    : elementsToFrames(template.layout_config?.elements || [], template.category_slug || '');
  res.json({
    template: {
      ...template,
      frames,
      translations: translations.map((t: any) => ({ ...t, customText: JSON.parse(t.custom_text_json || '{}') })),
    },
  });
});

router.get('/:id/frames', async (req, res) => {
  const template = await getTemplateById(Number(req.params.id));
  if (!template || !template.is_active) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  const frames = Array.isArray(template.layout_config?.frames) && template.layout_config.frames.length
    ? normalizeFrames(template.layout_config.frames)
    : elementsToFrames(template.layout_config?.elements || [], template.category_slug || '');
  res.json({ frames, library: frameLibrary(), schemaVersion: 3 });
});

router.post('/:id/favorite', async (req, res) => {
  const templateId = Number(req.params.id);
  const template = await getTemplateById(templateId);
  if (!template || !template.is_active) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  const existing = await queryOne<{ template_id: number }>(
    'SELECT template_id FROM template_favorites WHERE user_id = ? AND template_id = ?',
    [req.authUser!.id, templateId],
  );
  if (existing) {
    await execute('DELETE FROM template_favorites WHERE user_id = ? AND template_id = ?', [
      req.authUser!.id,
      templateId,
    ]);
    res.json({ isFavorite: false });
  } else {
    await execute('INSERT INTO template_favorites (user_id, template_id) VALUES (?, ?)', [
      req.authUser!.id,
      templateId,
    ]);
    res.json({ isFavorite: true });
  }
});

/** Records genuine template usage so "Popular" reflects real selections. */
router.post('/:id/usage', async (req, res) => {
  const parsed = z
    .object({
      eventId: z.number().int().positive().nullable().optional(),
      action: z.enum(['selected', 'applied', 'published']).default('selected'),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid template usage payload.' });
    return;
  }
  const templateId = Number(req.params.id);
  const template = await getTemplateById(templateId);
  if (!template || !template.is_active) {
    res.status(404).json({ error: 'Template not found.' });
    return;
  }
  await execute(
    `INSERT INTO template_usage (template_id, event_id, user_id, organization_id, action)
     VALUES (?, ?, ?, ?, ?)`,
    [
      templateId,
      parsed.data.eventId ?? null,
      req.authUser!.id,
      req.authUser!.organizationId ?? null,
      parsed.data.action,
    ],
  );
  await execute('UPDATE templates SET usage_count = usage_count + 1 WHERE id = ?', [templateId]);
  res.json({ ok: true });
});

export default router;
