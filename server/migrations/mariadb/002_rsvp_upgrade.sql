-- MariaDB Additive Migration 002: Advanced Guest Invitation & RSVP System

ALTER TABLE events
  ADD COLUMN rsvp_enabled TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN default_max_attendees INT NOT NULL DEFAULT 2,
  ADD COLUMN allow_accompanying_guests TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN require_accompanying_names TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN require_rsvp_phone TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN allow_rsvp_updates TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN show_qr_after_confirmation TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_checkin TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_downloadable_invitation TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_programme TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_gallery TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_countdown TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN enable_directions TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN gallery_urls_json LONGTEXT NULL;

ALTER TABLE guest_groups
  ADD COLUMN default_max_attendees INT NULL;

ALTER TABLE invitations
  ADD COLUMN authorized_guest_count INT NOT NULL DEFAULT 1;

UPDATE invitations i
INNER JOIN guests g ON g.id = i.guest_id
SET i.authorized_guest_count = 1 + COALESCE(g.accompanying_guests_allowed, 0);

ALTER TABLE rsvps
  ADD COLUMN accompanying_count INT NOT NULL DEFAULT 0,
  ADD COLUMN guest_phone VARCHAR(40) NULL;

UPDATE rsvps
SET accompanying_count = CASE
  WHEN response = 'declined' THEN 0
  WHEN attendee_count > 1 THEN attendee_count - 1
  ELSE 0
END;

ALTER TABLE qr_codes
  ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active';

UPDATE qr_codes
SET status = CASE
  WHEN is_active = 0 THEN 'revoked'
  ELSE 'active'
END;

ALTER TABLE check_ins
  ADD COLUMN invitation_id BIGINT UNSIGNED NULL,
  ADD INDEX idx_checkins_invitation (invitation_id),
  ADD CONSTRAINT fk_checkins_invitation FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS accompanying_guests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rsvp_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_accompanying_rsvp (rsvp_id),
  FOREIGN KEY (rsvp_id) REFERENCES rsvps(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rsvp_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invitation_id BIGINT UNSIGNED NOT NULL,
  previous_response VARCHAR(32) NULL,
  new_response VARCHAR(32) NOT NULL,
  previous_count INT NULL,
  new_count INT NOT NULL DEFAULT 0,
  changed_by VARCHAR(191) NOT NULL,
  notes VARCHAR(255) NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rsvp_history_invitation (invitation_id),
  FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE
) ENGINE=InnoDB;
