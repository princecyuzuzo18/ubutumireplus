import { execute, nowSql, queryOne } from '../database/db.ts';

export async function syncCategoryTranslation(params: {
  entityType: 'category' | 'subcategory';
  categoryId?: number | null;
  subcategoryId?: number | null;
  languageCode: 'en' | 'rw';
  name: string;
  description?: string | null;
}): Promise<void> {
  const targetId = params.entityType === 'category' ? params.categoryId : params.subcategoryId;
  if (!targetId) return;
  const translationKey = `${params.entityType}:${targetId}:${params.languageCode}`;
  const now = nowSql();

  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM event_category_translations WHERE translation_key = ?',
    [translationKey],
  );
  if (existing) {
    await execute(
      'UPDATE event_category_translations SET name = ?, description = ?, updated_at = ? WHERE id = ?',
      [params.name, params.description ?? null, now, existing.id],
    );
  } else {
    await execute(
      `INSERT INTO event_category_translations
        (translation_key, entity_type, category_id, subcategory_id, language_code, name, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        translationKey,
        params.entityType,
        params.entityType === 'category' ? targetId : null,
        params.entityType === 'subcategory' ? targetId : null,
        params.languageCode,
        params.name,
        params.description ?? null,
      ],
    );
  }
}
