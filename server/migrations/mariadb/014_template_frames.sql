-- Universal editable frame engine metadata and guest personalization storage.
-- Existing templates, designs, favorites, usage and snapshots are reused.

ALTER TABLE templates ADD COLUMN frame_schema_version INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS invitation_personalizations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT UNSIGNED NOT NULL,
  invitation_id BIGINT UNSIGNED NULL,
  guest_name VARCHAR(255) NULL,
  family_name VARCHAR(255) NULL,
  qr_visible TINYINT(1) NOT NULL DEFAULT 1,
  data_json LONGTEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_personalizations_event FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  CONSTRAINT fk_personalizations_invitation FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
  KEY idx_personalizations_event (event_id),
  KEY idx_personalizations_invitation (invitation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
