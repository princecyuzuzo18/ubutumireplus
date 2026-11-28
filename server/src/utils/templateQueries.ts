import { query } from '../database/db.ts';
import { CATEGORY_SLUG_ALIAS } from '../database/seedCategoriesData.ts';

export interface TemplateQueryOptions {
  search?: string;
  category?: string;
  tier?: string;
  color?: string;
  style?: string;
  collection?: string;
  sort?: string;
  userId?: number | null;
  includeInactive?: boolean;
}

function parseConfig(value: unknown): Record<string, any> {
  if (value && typeof value === 'object') return value as Record<string, any>;
  try {
    return JSON.parse(String(value || '{}'));
  } catch {
    return {};
  }
}

/** One catalogue query shared by the public marketplace and signed-in workspace. */
export async function listTemplates(options: TemplateQueryOptions = {}): Promise<Record<string, any>[]> {
  const {
    search = '', category = '', tier = '', color = '', style = '', collection = '',
    sort = 'default', userId = null, includeInactive = false,
  } = options;
  const params: unknown[] = [];
  let sql = 'SELECT t.* FROM templates t WHERE 1 = 1';
  if (!includeInactive) sql += ' AND t.is_active = 1';

  if (category) {
    const slugs = [category];
    for (const [legacy, canonical] of Object.entries(CATEGORY_SLUG_ALIAS)) {
      if (canonical === category && !slugs.includes(legacy)) slugs.push(legacy);
    }
    const placeholders = slugs.map(() => '?').join(', ');
    sql += ` AND (t.category_slug IN (${placeholders}) OR EXISTS (
      SELECT 1 FROM template_categories tc WHERE tc.template_id = t.id AND tc.category_slug IN (${placeholders})
    ))`;
    params.push(...slugs, ...slugs);
  }
  if (tier === 'free' || tier === 'premium') {
    sql += ' AND t.tier = ?';
    params.push(tier);
  }
  if (color.trim()) {
    sql += ' AND (LOWER(t.primary_color) = ? OR LOWER(t.secondary_color) = ? OR LOWER(t.background_color) = ?)';
    const value = color.trim().toLowerCase();
    params.push(value, value, value);
  }
  if (style.trim()) {
    sql += ' AND t.style = ?';
    params.push(style.trim());
  }
  if (collection.trim()) {
    sql += ' AND t.collection_slug = ?';
    params.push(collection.trim());
  }
  if (search.trim()) {
    const like = `%${search.trim().toLowerCase()}%`;
    sql += ` AND (LOWER(t.name) LIKE ? OR LOWER(t.description_en) LIKE ? OR LOWER(t.description_rw) LIKE ?
      OR EXISTS (SELECT 1 FROM template_translations tt WHERE tt.template_id = t.id AND LOWER(tt.name) LIKE ?))`;
    params.push(like, like, like, like);
  }

  if (sort === 'popular') {
    sql += ' ORDER BY t.usage_count DESC, t.id DESC';
  } else if (sort === 'newest') {
    sql += ' ORDER BY t.created_at DESC, t.id DESC';
  } else {
    sql += ' ORDER BY t.sort_order ASC, t.id ASC';
  }

  const rows = await query<Record<string, any>>(sql, params);
  const favoriteIds = new Set<number>();
  if (userId) {
    const favorites = await query<{ template_id: number }>(
      'SELECT template_id FROM template_favorites WHERE user_id = ?',
      [userId],
    );
    for (const fav of favorites) favoriteIds.add(Number(fav.template_id));
  }

  return rows.map((row) => {
    const layout_config = parseConfig(row.layout_config_json);
    return {
      ...row,
      layout_config,
      frameCount: Array.isArray(layout_config.frames) ? layout_config.frames.length : 0,
      isFavorite: favoriteIds.has(Number(row.id)),
    };
  });
}

export async function getTemplateById(id: number): Promise<Record<string, any> | null> {
  const rows = await query<Record<string, any>>('SELECT * FROM templates WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return null;
  return { ...rows[0], layout_config: parseConfig(rows[0].layout_config_json) };
}

export async function getTemplateBySlug(slug: string): Promise<Record<string, any> | null> {
  const rows = await query<Record<string, any>>('SELECT * FROM templates WHERE slug = ? LIMIT 1', [slug]);
  if (!rows[0]) return null;
  return { ...rows[0], layout_config: parseConfig(rows[0].layout_config_json) };
}
