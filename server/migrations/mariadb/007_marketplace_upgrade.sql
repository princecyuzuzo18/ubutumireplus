-- Premium template marketplace, collections, translations and normalized design storage (MariaDB).

CREATE TABLE IF NOT EXISTS template_collections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(100) NOT NULL UNIQUE,
  name_en VARCHAR(150) NOT NULL,
  name_rw VARCHAR(150) NOT NULL,
  description_en TEXT NOT NULL,
  description_rw TEXT NOT NULL,
  accent_color VARCHAR(20) NOT NULL DEFAULT '#D4AF37',
  icon_name VARCHAR(60) NOT NULL DEFAULT 'sparkles',
  cover_image_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS template_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id BIGINT UNSIGNED NOT NULL,
  category_slug VARCHAR(120) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_template_category (template_id, category_slug),
  KEY idx_template_categories_slug (category_slug),
  CONSTRAINT fk_template_categories_template FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS template_translations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id BIGINT UNSIGNED NOT NULL,
  language VARCHAR(20) NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  custom_text_json LONGTEXT NOT NULL DEFAULT '{}',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_template_translation (template_id, language),
  KEY idx_template_translations_lang (language),
  CONSTRAINT fk_template_translations_template FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS template_usage (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_id BIGINT UNSIGNED NOT NULL,
  event_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  organization_id BIGINT UNSIGNED NULL,
  action VARCHAR(30) NOT NULL DEFAULT 'selected',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_template_usage_template (template_id),
  KEY idx_template_usage_created (created_at),
  CONSTRAINT fk_template_usage_template FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE,
  CONSTRAINT fk_template_usage_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL,
  CONSTRAINT fk_template_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_template_usage_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invitation_design_elements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  design_id BIGINT UNSIGNED NOT NULL,
  element_key VARCHAR(80) NOT NULL,
  element_type VARCHAR(40) NOT NULL,
  label VARCHAR(150) NOT NULL DEFAULT '',
  content_json LONGTEXT NOT NULL DEFAULT '{}',
  style_json LONGTEXT NOT NULL DEFAULT '{}',
  position_x DECIMAL(8,3) NOT NULL DEFAULT 0,
  position_y DECIMAL(8,3) NOT NULL DEFAULT 0,
  width DECIMAL(8,3) NOT NULL DEFAULT 80,
  height DECIMAL(8,3) NOT NULL DEFAULT 0,
  z_index INT NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_design_elements_design (design_id),
  CONSTRAINT fk_design_elements_design FOREIGN KEY (design_id) REFERENCES invitation_designs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invitation_design_snapshots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT UNSIGNED NOT NULL,
  design_id BIGINT UNSIGNED NULL,
  template_id BIGINT UNSIGNED NULL,
  name VARCHAR(150) NOT NULL,
  config_json LONGTEXT NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_design_snapshots_event (event_id),
  CONSTRAINT fk_design_snapshots_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_design_snapshots_design FOREIGN KEY (design_id) REFERENCES invitation_designs(id) ON DELETE SET NULL,
  CONSTRAINT fk_design_snapshots_template FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE SET NULL,
  CONSTRAINT fk_design_snapshots_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
