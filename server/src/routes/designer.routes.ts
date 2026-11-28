import { Router } from 'express';
import { z } from 'zod';
import { execute, nowSql, query, queryOne, withTransaction } from '../database/db.ts';
import { assertEventPermission, requireAuth } from '../middleware/rbac.ts';
import { logActivity } from '../utils/audit.ts';
import {
  analyzeFrames,
  personalizeConfig,
  syncFramesFromElements,
  withUniversalFrames,
} from '../../../shared/templateFrames.ts';

const router = Router();
router.use(requireAuth);

function parseDesignRow(row: Record<string, any> | null): Record<string, any> | null {
  if (!row) return null;
  let config: Record<string, any> = {};
  try {
    config = JSON.parse(row.design_json || '{}');
  } catch {
    config = {};
  }
  return {
    id: row.id,
    eventId: row.event_id,
    templateId: row.template_id,
    name: row.name || 'Untitled design',
    schemaVersion: row.schema_version || 1,
    config,
    isPublished: Boolean(row.is_published),
    lastAutosavedAt: row.last_autosaved_at,
  };
}

async function eventCategorySlug(eventId: number): Promise<string> {
  const row = await queryOne<{ category_slug: string }>(
    `SELECT c.slug AS category_slug FROM events e
     LEFT JOIN event_categories c ON c.id = e.category_id
     WHERE e.id = ?`,
    [eventId],
  );
  return row?.category_slug || '';
}

/** Keeps `frames` and `elements` aligned for every saved design. */
function universalConfig(raw: Record<string, any>, categorySlug: string): Record<string, any> {
  const synced = syncFramesFromElements(raw, categorySlug);
  return withUniversalFrames({ ...raw, frames: synced }, categorySlug);
}

/** Stores each canvas element as a real database row for later editing/reporting. */
async function syncDesignElements(designId: number, elements: unknown[]): Promise<void> {
  await execute('DELETE FROM invitation_design_elements WHERE design_id = ?', [designId]);
  let index = 0;
  for (const raw of elements) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as Record<string, any>;
    const content = {
      text: el.text ?? '',
      imageUrl: el.imageUrl ?? null,
      label: el.label ?? '',
    };
    const style: Record<string, unknown> = {};
    for (const key of [
      'fontSize', 'fontWeight', 'fontFamily', 'color', 'backgroundColor', 'borderColor', 'borderWidth',
      'borderRadius', 'shadow', 'align', 'opacity', 'lineHeight', 'letterSpacing', 'padding', 'objectFit',
      'focalX', 'focalY',
    ]) {
      if (el[key] !== undefined) style[key] = el[key];
    }
    await execute(
      `INSERT INTO invitation_design_elements
        (design_id, element_key, element_type, label, content_json, style_json,
         position_x, position_y, width, height, z_index, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        designId,
        String(el.id || `element-${index}`),
        String(el.type || 'text'),
        String(el.label || ''),
        JSON.stringify(content),
        JSON.stringify(style),
        Number(el.x) || 0,
        Number(el.y) || 0,
        Number(el.width) || 80,
        Number(el.height) || 0,
        Number(el.zIndex) || index,
        index,
      ],
    );
    index += 1;
  }
}

router.get('/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;

  const row = await queryOne<Record<string, any>>(
    'SELECT * FROM invitation_designs WHERE event_id = ?',
    [eventId],
  );
  const design = parseDesignRow(row);
  if (design) {
    design.frames = Array.isArray(design.config?.frames) ? design.config.frames : [];
    const elements = await query<Record<string, any>>(
      `SELECT element_key, element_type, label, content_json, style_json,
              position_x, position_y, width, height, z_index, sort_order
       FROM invitation_design_elements WHERE design_id = ? ORDER BY sort_order ASC`,
      [design.id],
    );
    design.elements = elements.map((el) => ({
      id: el.element_key,
      type: el.element_type,
      label: el.label,
      ...JSON.parse(el.content_json || '{}'),
      x: Number(el.position_x),
      y: Number(el.position_y),
      width: Number(el.width),
      height: Number(el.height),
      zIndex: el.z_index,
      sortOrder: el.sort_order,
      ...JSON.parse(el.style_json || '{}'),
    }));
  }
  res.json({ design });
});

router.post('/:eventId', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;

  const schema = z.object({
    templateId: z.number().int().positive().nullable().optional(),
    config: z.record(z.string(), z.unknown()),
    isPublished: z.boolean().optional().default(false),
    isAutosave: z.boolean().optional().default(false),
    schemaVersion: z.number().int().min(1).max(10).optional().default(2),
    name: z.string().trim().max(150).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid invitation design payload.' });
    return;
  }

  const now = nowSql();
  const config = universalConfig(parsed.data.config, await eventCategorySlug(eventId));
  const designJson = JSON.stringify(config);
  const elements = Array.isArray(config.elements) ? (config.elements as unknown[]) : [];

  const result = await withTransaction(async () => {
    const existing = await queryOne<{ id: number; is_published: number; template_id: number | null }>(
      'SELECT id, is_published, template_id FROM invitation_designs WHERE event_id = ?',
      [eventId],
    );
    let designId: number;
    if (existing) {
      designId = existing.id;
      await execute(
        `UPDATE invitation_designs
         SET template_id = ?, design_json = ?, schema_version = ?, name = COALESCE(?, name),
             is_published = ?, last_autosaved_at = ?, updated_at = ?
         WHERE id = ?`,
        [
          parsed.data.templateId ?? null,
          designJson,
          config.schemaVersion || parsed.data.schemaVersion,
          parsed.data.name ?? null,
          parsed.data.isPublished ? 1 : existing.is_published,
          now,
          now,
          existing.id,
        ],
      );
    } else {
      const inserted = await execute(
        `INSERT INTO invitation_designs
          (event_id, template_id, design_json, schema_version, name, is_published, last_autosaved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          parsed.data.templateId ?? null,
          designJson,
          config.schemaVersion || parsed.data.schemaVersion,
          parsed.data.name ?? 'Invitation design',
          parsed.data.isPublished ? 1 : 0,
          now,
        ],
      );
      designId = inserted.insertId;
    }
    await syncDesignElements(designId, elements);
    return { designId, existing };
  });

  if (parsed.data.isPublished) {
    await execute("UPDATE events SET status = 'published', updated_at = ? WHERE id = ? AND status = 'draft'", [
      now,
      eventId,
    ]);
  }

  // Count a template as used once per event/template combination, not on each autosave.
  if (parsed.data.templateId) {
    const alreadyUsed = await queryOne<{ id: number }>(
      'SELECT id FROM template_usage WHERE template_id = ? AND event_id = ? LIMIT 1',
      [parsed.data.templateId, eventId],
    );
    if (!alreadyUsed) {
      await execute(
        `INSERT INTO template_usage (template_id, event_id, user_id, organization_id, action)
         VALUES (?, ?, ?, ?, ?)`,
        [
          parsed.data.templateId,
          eventId,
          req.authUser!.id,
          req.authUser!.organizationId ?? null,
          parsed.data.isPublished ? 'published' : 'applied',
        ],
      );
      await execute('UPDATE templates SET usage_count = usage_count + 1 WHERE id = ?', [parsed.data.templateId]);
    }
  }

  if (!parsed.data.isAutosave) {
    await logActivity({
      userId: req.authUser!.id,
      organizationId: req.authUser!.organizationId,
      action: parsed.data.isPublished ? 'design.published' : 'design.saved',
      entityType: 'invitation_design',
      entityId: eventId,
      ipAddress: req.ip,
    });
  }

  res.json({ ok: true, designId: result.designId, lastAutosavedAt: now });
});

router.get('/:eventId/snapshots', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const snapshots = await query<Record<string, any>>(
    `SELECT id, name, template_id, created_at, created_by FROM invitation_design_snapshots
     WHERE event_id = ? ORDER BY id DESC`,
    [eventId],
  );
  res.json({ snapshots });
});

/** Duplicate the current design (or a supplied config) into a named snapshot. */
router.post('/:eventId/snapshots', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(150),
      config: z.record(z.string(), z.unknown()).optional(),
      templateId: z.number().int().positive().nullable().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid snapshot payload.' });
    return;
  }
  let config = parsed.data.config;
  let templateId = parsed.data.templateId ?? null;
  if (!config) {
    const row = await queryOne<Record<string, any>>(
      'SELECT design_json, template_id FROM invitation_designs WHERE event_id = ?',
      [eventId],
    );
    if (!row) {
      res.status(404).json({ error: 'No saved design to duplicate.' });
      return;
    }
    config = JSON.parse(row.design_json || '{}');
    templateId = parsed.data.templateId ?? row.template_id;
  }
  const designRow = await queryOne<{ id: number }>('SELECT id FROM invitation_designs WHERE event_id = ?', [eventId]);
  const inserted = await execute(
    `INSERT INTO invitation_design_snapshots (event_id, design_id, template_id, name, config_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [eventId, designRow?.id ?? null, templateId, parsed.data.name, JSON.stringify(config), req.authUser!.id],
  );
  await logActivity({
    userId: req.authUser!.id,
    organizationId: req.authUser!.organizationId,
    action: 'design.duplicated',
    entityType: 'invitation_design',
    entityId: eventId,
    ipAddress: req.ip,
  });
  res.status(201).json({ id: inserted.insertId });
});

router.post('/:eventId/snapshots/:snapshotId/restore', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const snapshot = await queryOne<Record<string, any>>(
    'SELECT config_json, template_id FROM invitation_design_snapshots WHERE id = ? AND event_id = ?',
    [Number(req.params.snapshotId), eventId],
  );
  if (!snapshot) {
    res.status(404).json({ error: 'Snapshot not found.' });
    return;
  }
  const rawConfig = JSON.parse(snapshot.config_json || '{}');
  const config = universalConfig(rawConfig, await eventCategorySlug(eventId));
  const elements = Array.isArray(config.elements) ? config.elements : [];
  const now = nowSql();
  await withTransaction(async () => {
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM invitation_designs WHERE event_id = ?',
      [eventId],
    );
    let designId: number;
    if (existing) {
      designId = existing.id;
      await execute(
        'UPDATE invitation_designs SET design_json = ?, template_id = ?, schema_version = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(config), snapshot.template_id, config.schemaVersion || 3, now, designId],
      );
    } else {
      const inserted = await execute(
        `INSERT INTO invitation_designs (event_id, template_id, design_json, schema_version, name, last_autosaved_at)
         VALUES (?, ?, ?, ?, 'Restored design', ?)`,
        [eventId, snapshot.template_id, JSON.stringify(config), config.schemaVersion || 3, now],
      );
      designId = inserted.insertId;
    }
    await syncDesignElements(designId, elements);
  });
  res.json({ ok: true, config });
});

/** Guest/family overrides are stored per invitation; master templates are never changed. */
router.get('/:eventId/personalizations', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const rows = await query<Record<string, any>>(
    `SELECT id, invitation_id, guest_name, family_name, qr_visible, data_json, created_at, updated_at
     FROM invitation_personalizations WHERE event_id = ? ORDER BY id DESC`,
    [eventId],
  );
  res.json({
    personalizations: rows.map((row) => ({
      ...row,
      qrVisible: Boolean(row.qr_visible),
      data: JSON.parse(row.data_json || '{}'),
    })),
  });
});

router.post('/:eventId/personalizations', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const parsed = z
    .object({
      invitationId: z.number().int().positive().nullable().optional(),
      guestName: z.string().trim().max(255).optional().default(''),
      familyName: z.string().trim().max(255).optional().default(''),
      qrVisible: z.boolean().optional().default(true),
      data: z.record(z.string(), z.unknown()).optional().default({}),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid personalization payload.' });
    return;
  }
  const invitationId = parsed.data.invitationId ?? null;
  if (invitationId) {
    const invitation = await queryOne<{ id: number }>(
      'SELECT id FROM invitations WHERE id = ? AND event_id = ?',
      [invitationId, eventId],
    );
    if (!invitation) {
      res.status(404).json({ error: 'Invitation not found for this event.' });
      return;
    }
  }
  if (invitationId) {
    await execute('DELETE FROM invitation_personalizations WHERE event_id = ? AND invitation_id = ?', [eventId, invitationId]);
  } else {
    await execute('DELETE FROM invitation_personalizations WHERE event_id = ? AND invitation_id IS NULL', [eventId]);
  }
  const inserted = await execute(
    `INSERT INTO invitation_personalizations
      (event_id, invitation_id, guest_name, family_name, qr_visible, data_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      eventId,
      invitationId,
      parsed.data.guestName || null,
      parsed.data.familyName || null,
      parsed.data.qrVisible ? 1 : 0,
      JSON.stringify(parsed.data.data),
    ],
  );
  res.status(201).json({ ok: true, id: inserted.insertId });
});

/** Returns a guest-specific copy. The stored design and template remain untouched. */
router.post('/:eventId/personalize', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const parsed = z
    .object({
      config: z.record(z.string(), z.unknown()).optional(),
      values: z.record(z.string(), z.unknown()).optional().default({}),
      viewport: z.enum(['desktop', 'mobile', 'print']).optional().default('desktop'),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid personalization preview payload.' });
    return;
  }
  let config = parsed.data.config as Record<string, any> | undefined;
  if (!config) {
    const row = await queryOne<{ design_json: string }>(
      'SELECT design_json FROM invitation_designs WHERE event_id = ?',
      [eventId],
    );
    if (!row) {
      res.status(404).json({ error: 'No saved design to personalize.' });
      return;
    }
    config = JSON.parse(row.design_json || '{}');
  }
  const values = parsed.data.values as any;
  const designConfig: Record<string, any> = config || {};
  const result = personalizeConfig(universalConfig(designConfig, await eventCategorySlug(eventId)), {
    event: values.event || {},
    guest: values.guest || { full_name: values.guestName || '' },
    invitation: values.invitation || {},
    schedules: values.schedules || [],
    overrides: values.overrides || {},
  }, parsed.data.viewport);
  res.json({ config: result });
});

/** Machine-checkable layout warnings for text fit, overlap and missing data. */
router.post('/:eventId/validate', async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!(await assertEventPermission(req, res, eventId, 'designer.edit'))) return;
  const parsed = z
    .object({
      config: z.record(z.string(), z.unknown()).optional(),
      values: z.record(z.string(), z.unknown()).optional().default({}),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid validation payload.' });
    return;
  }
  let config = parsed.data.config as Record<string, any> | undefined;
  if (!config) {
    const row = await queryOne<{ design_json: string }>(
      'SELECT design_json FROM invitation_designs WHERE event_id = ?',
      [eventId],
    );
    if (!row) {
      res.status(404).json({ error: 'No saved design to validate.' });
      return;
    }
    config = JSON.parse(row.design_json || '{}');
  }
  const designConfig: Record<string, any> = config || {};
  const normalized = universalConfig(designConfig, await eventCategorySlug(eventId));
  const values = parsed.data.values as any;
  const personalization = {
    event: values.event || {},
    guest: values.guest || {},
    invitation: values.invitation || {},
    schedules: values.schedules || [],
    overrides: values.overrides || {},
  };
  res.json({
    warnings: {
      desktop: analyzeFrames(normalized.frames || [], personalization, 'desktop'),
      mobile: analyzeFrames(normalized.frames || [], personalization, 'mobile'),
      print: analyzeFrames(normalized.frames || [], personalization, 'print'),
    },
  });
});

export default router;
