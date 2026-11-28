import { query } from '../database/db.ts';
import { CATEGORY_SLUG_ALIAS } from '../database/seedCategoriesData.ts';

export interface StructuredSubcategory {
  id: number;
  category_id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  description_en: string | null;
  description_rw: string | null;
  icon_name: string;
  image_url: string | null;
  is_active: number;
  sort_order: number;
  event_count: number;
  translations: {
    en: { name: string; description: string | null };
    rw: { name: string; description: string | null };
  };
}

export interface StructuredCategory {
  id: number;
  slug: string;
  name_en: string;
  name_rw: string;
  description_en: string | null;
  description_rw: string | null;
  icon_name: string;
  image_url: string | null;
  is_custom: number;
  created_by_organization_id: number | null;
  created_by_organization_name: string | null;
  review_status: 'approved' | 'pending' | 'rejected';
  is_active: number;
  sort_order: number;
  event_count: number;
  template_count: number;
  translations: {
    en: { name: string; description: string | null };
    rw: { name: string; description: string | null };
  };
  subcategories: StructuredSubcategory[];
}

export async function getStructuredCategories(options?: {
  includeInactive?: boolean;
  includeUnapproved?: boolean;
  organizationId?: number | null;
  search?: string;
}): Promise<StructuredCategory[]> {
  const includeInactive = options?.includeInactive ?? false;
  const includeUnapproved = options?.includeUnapproved ?? false;
  const organizationId = options?.organizationId ?? null;
  const search = (options?.search || '').trim().toLowerCase();

  let catSql = `
    SELECT c.*, o.name AS created_by_organization_name,
      (SELECT COUNT(*) FROM events e WHERE e.category_id = c.id) AS event_count
    FROM event_categories c
    LEFT JOIN organizations o ON o.id = c.created_by_organization_id
    WHERE 1=1
  `;
  const catParams: unknown[] = [];

  if (!includeInactive) {
    catSql += ' AND c.is_active = 1';
  }
  if (!includeUnapproved) {
    if (organizationId) {
      catSql += " AND (c.review_status = 'approved' OR (c.is_custom = 1 AND c.created_by_organization_id = ? AND c.review_status != 'rejected'))";
      catParams.push(organizationId);
    } else {
      catSql += " AND c.review_status = 'approved'";
    }
  }
  catSql += ' ORDER BY c.is_custom ASC, c.sort_order ASC, c.id ASC';

  const catRows = await query<any>(catSql, catParams);
  if (catRows.length === 0) return [];

  let subSql = `
    SELECT s.*,
      (SELECT COUNT(*) FROM events e WHERE e.subcategory_id = s.id) AS event_count
    FROM event_subcategories s
    WHERE 1=1
  `;
  if (!includeInactive) {
    subSql += ' AND s.is_active = 1';
  }
  subSql += ' ORDER BY s.sort_order ASC, s.id ASC';
  const subRows = await query<any>(subSql);

  const transRows = await query<{
    entity_type: 'category' | 'subcategory';
    category_id: number | null;
    subcategory_id: number | null;
    language_code: string;
    name: string;
    description: string | null;
  }>('SELECT entity_type, category_id, subcategory_id, language_code, name, description FROM event_category_translations');

  const tplRows = await query<{ category_slug: string }>('SELECT category_slug FROM templates WHERE is_active = 1');

  const catTransMap = new Map<number, { en?: { name: string; description: string | null }; rw?: { name: string; description: string | null } }>();
  const subTransMap = new Map<number, { en?: { name: string; description: string | null }; rw?: { name: string; description: string | null } }>();

  for (const tr of transRows) {
    if (tr.entity_type === 'category' && tr.category_id) {
      const entry = catTransMap.get(tr.category_id) || {};
      if (tr.language_code === 'en' || tr.language_code === 'rw') {
        entry[tr.language_code] = { name: tr.name, description: tr.description };
      }
      catTransMap.set(tr.category_id, entry);
    } else if (tr.entity_type === 'subcategory' && tr.subcategory_id) {
      const entry = subTransMap.get(tr.subcategory_id) || {};
      if (tr.language_code === 'en' || tr.language_code === 'rw') {
        entry[tr.language_code] = { name: tr.name, description: tr.description };
      }
      subTransMap.set(tr.subcategory_id, entry);
    }
  }

  const templateCounts = new Map<string, number>();
  for (const tpl of tplRows) {
    const canonicalSlug = CATEGORY_SLUG_ALIAS[tpl.category_slug] || tpl.category_slug;
    templateCounts.set(canonicalSlug, (templateCounts.get(canonicalSlug) || 0) + 1);
    if (canonicalSlug !== tpl.category_slug) {
      templateCounts.set(tpl.category_slug, (templateCounts.get(tpl.category_slug) || 0) + 1);
    }
  }

  const subsByCat = new Map<number, StructuredSubcategory[]>();
  for (const s of subRows) {
    const tMap = subTransMap.get(s.id);
    const subItem: StructuredSubcategory = {
      id: Number(s.id),
      category_id: Number(s.category_id),
      slug: s.slug,
      name_en: tMap?.en?.name || s.name_en,
      name_rw: tMap?.rw?.name || s.name_rw,
      description_en: tMap?.en?.description ?? s.description_en ?? null,
      description_rw: tMap?.rw?.description ?? s.description_rw ?? null,
      icon_name: s.icon_name || 'Sparkles',
      image_url: s.image_url ?? null,
      is_active: Number(s.is_active ?? 1),
      sort_order: Number(s.sort_order ?? 0),
      event_count: Number(s.event_count ?? 0),
      translations: {
        en: { name: tMap?.en?.name || s.name_en, description: tMap?.en?.description ?? s.description_en ?? null },
        rw: { name: tMap?.rw?.name || s.name_rw, description: tMap?.rw?.description ?? s.description_rw ?? null },
      },
    };
    const list = subsByCat.get(subItem.category_id) || [];
    list.push(subItem);
    subsByCat.set(subItem.category_id, list);
  }

  const structured: StructuredCategory[] = [];
  for (const c of catRows) {
    const tMap = catTransMap.get(c.id);
    const nameEn = tMap?.en?.name || c.name_en;
    const nameRw = tMap?.rw?.name || c.name_rw;
    const descEn = tMap?.en?.description ?? c.description_en ?? null;
    const descRw = tMap?.rw?.description ?? c.description_rw ?? null;
    const allSubs = subsByCat.get(Number(c.id)) || [];

    if (search) {
      const catMatches =
        nameEn.toLowerCase().includes(search) ||
        nameRw.toLowerCase().includes(search) ||
        (descEn || '').toLowerCase().includes(search) ||
        (descRw || '').toLowerCase().includes(search);

      const matchingSubs = allSubs.filter(
        (sub) =>
          sub.name_en.toLowerCase().includes(search) ||
          sub.name_rw.toLowerCase().includes(search) ||
          (sub.description_en || '').toLowerCase().includes(search) ||
          (sub.description_rw || '').toLowerCase().includes(search),
      );

      if (!catMatches && matchingSubs.length === 0) {
        continue;
      }

      structured.push({
        id: Number(c.id),
        slug: c.slug,
        name_en: nameEn,
        name_rw: nameRw,
        description_en: descEn,
        description_rw: descRw,
        icon_name: c.icon_name || 'Sparkles',
        image_url: c.image_url ?? null,
        is_custom: Number(c.is_custom ?? 0),
        created_by_organization_id: c.created_by_organization_id ? Number(c.created_by_organization_id) : null,
        created_by_organization_name: c.created_by_organization_name ?? null,
        review_status: c.review_status || 'approved',
        is_active: Number(c.is_active ?? 1),
        sort_order: Number(c.sort_order ?? 0),
        event_count: Number(c.event_count ?? 0),
        template_count: templateCounts.get(c.slug) || 0,
        translations: {
          en: { name: nameEn, description: descEn },
          rw: { name: nameRw, description: descRw },
        },
        subcategories: catMatches && matchingSubs.length === 0 ? allSubs : matchingSubs,
      });
    } else {
      structured.push({
        id: Number(c.id),
        slug: c.slug,
        name_en: nameEn,
        name_rw: nameRw,
        description_en: descEn,
        description_rw: descRw,
        icon_name: c.icon_name || 'Sparkles',
        image_url: c.image_url ?? null,
        is_custom: Number(c.is_custom ?? 0),
        created_by_organization_id: c.created_by_organization_id ? Number(c.created_by_organization_id) : null,
        created_by_organization_name: c.created_by_organization_name ?? null,
        review_status: c.review_status || 'approved',
        is_active: Number(c.is_active ?? 1),
        sort_order: Number(c.sort_order ?? 0),
        event_count: Number(c.event_count ?? 0),
        template_count: templateCounts.get(c.slug) || 0,
        translations: {
          en: { name: nameEn, description: descEn },
          rw: { name: nameRw, description: descRw },
        },
        subcategories: allSubs,
      });
    }
  }

  return structured;
}
