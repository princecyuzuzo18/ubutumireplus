PRAGMA foreign_keys = ON;

ALTER TABLE event_categories ADD COLUMN image_url TEXT;
ALTER TABLE event_categories ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;
ALTER TABLE event_categories ADD COLUMN created_by_organization_id INTEGER REFERENCES organizations(id) ON DELETE SET NULL;
ALTER TABLE event_categories ADD COLUMN review_status TEXT NOT NULL DEFAULT 'approved' CHECK (review_status IN ('approved', 'pending', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_event_categories_active_sort ON event_categories(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_event_categories_custom_status ON event_categories(is_custom, review_status);

CREATE TABLE IF NOT EXISTS event_subcategories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_rw TEXT NOT NULL,
  description_en TEXT,
  description_rw TEXT,
  icon_name TEXT NOT NULL DEFAULT 'Sparkles',
  image_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_event_subcategories_cat ON event_subcategories(category_id, sort_order);

CREATE TABLE IF NOT EXISTS event_category_translations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  translation_key TEXT NOT NULL UNIQUE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('category', 'subcategory')),
  category_id INTEGER,
  subcategory_id INTEGER,
  language_code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE CASCADE,
  FOREIGN KEY (subcategory_id) REFERENCES event_subcategories(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cat_translations_cat ON event_category_translations(category_id, language_code);
CREATE INDEX IF NOT EXISTS idx_cat_translations_subcat ON event_category_translations(subcategory_id, language_code);

ALTER TABLE events ADD COLUMN subcategory_id INTEGER REFERENCES event_subcategories(id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN category_details_json TEXT;

CREATE INDEX IF NOT EXISTS idx_events_category ON events(category_id);
CREATE INDEX IF NOT EXISTS idx_events_subcategory ON events(subcategory_id);
