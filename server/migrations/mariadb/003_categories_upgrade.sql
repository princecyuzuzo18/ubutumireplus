USE ubutumire_plus_db;

ALTER TABLE event_categories
  ADD COLUMN image_url VARCHAR(500) NULL AFTER icon_name,
  ADD COLUMN is_custom TINYINT(1) NOT NULL DEFAULT 0 AFTER image_url,
  ADD COLUMN created_by_organization_id BIGINT UNSIGNED NULL AFTER is_custom,
  ADD COLUMN review_status ENUM('approved', 'pending', 'rejected') NOT NULL DEFAULT 'approved' AFTER created_by_organization_id,
  ADD INDEX idx_event_categories_active_sort (is_active, sort_order),
  ADD INDEX idx_event_categories_custom_status (is_custom, review_status),
  ADD CONSTRAINT fk_event_cat_org FOREIGN KEY (created_by_organization_id) REFERENCES organizations(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS event_subcategories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name_en VARCHAR(160) NOT NULL,
  name_rw VARCHAR(160) NOT NULL,
  description_en TEXT,
  description_rw TEXT,
  icon_name VARCHAR(64) NOT NULL DEFAULT 'Sparkles',
  image_url VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_event_subcategories_cat (category_id, sort_order),
  FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS event_category_translations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  translation_key VARCHAR(120) NOT NULL UNIQUE,
  entity_type ENUM('category', 'subcategory') NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  subcategory_id BIGINT UNSIGNED NULL,
  language_code VARCHAR(10) NOT NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_cat_translations_cat (category_id, language_code),
  INDEX idx_cat_translations_subcat (subcategory_id, language_code),
  FOREIGN KEY (category_id) REFERENCES event_categories(id) ON DELETE CASCADE,
  FOREIGN KEY (subcategory_id) REFERENCES event_subcategories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE events
  ADD COLUMN subcategory_id BIGINT UNSIGNED NULL AFTER category_id,
  ADD COLUMN category_details_json LONGTEXT NULL AFTER additional_instructions,
  ADD INDEX idx_events_category (category_id),
  ADD INDEX idx_events_subcategory (subcategory_id),
  ADD CONSTRAINT fk_events_subcategory FOREIGN KEY (subcategory_id) REFERENCES event_subcategories(id) ON DELETE SET NULL;
