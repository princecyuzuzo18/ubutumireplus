PRAGMA foreign_keys = ON;

ALTER TABLE events ADD COLUMN rsvp_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN default_max_attendees INTEGER NOT NULL DEFAULT 2;
ALTER TABLE events ADD COLUMN allow_accompanying_guests INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN require_accompanying_names INTEGER NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN require_rsvp_phone INTEGER NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN allow_rsvp_updates INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN show_qr_after_confirmation INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_checkin INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_downloadable_invitation INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_programme INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_gallery INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_countdown INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN enable_directions INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN gallery_urls_json TEXT;

ALTER TABLE guest_groups ADD COLUMN default_max_attendees INTEGER;

ALTER TABLE invitations ADD COLUMN authorized_guest_count INTEGER NOT NULL DEFAULT 1;

UPDATE invitations
SET authorized_guest_count = COALESCE(
  (SELECT 1 + g.accompanying_guests_allowed FROM guests g WHERE g.id = invitations.guest_id),
  1
);

ALTER TABLE rsvps ADD COLUMN accompanying_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rsvps ADD COLUMN guest_phone TEXT;

UPDATE rsvps
SET accompanying_count = CASE
  WHEN response = 'declined' THEN 0
  WHEN attendee_count > 1 THEN attendee_count - 1
  ELSE 0
END;

ALTER TABLE qr_codes ADD COLUMN status TEXT NOT NULL DEFAULT 'active';

UPDATE qr_codes
SET status = CASE
  WHEN is_active = 0 THEN 'revoked'
  ELSE 'active'
END;

ALTER TABLE check_ins ADD COLUMN invitation_id INTEGER REFERENCES invitations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_checkins_invitation ON check_ins(invitation_id);

CREATE TABLE IF NOT EXISTS accompanying_guests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rsvp_id INTEGER NOT NULL,
  full_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (rsvp_id) REFERENCES rsvps(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_accompanying_rsvp ON accompanying_guests(rsvp_id);

CREATE TABLE IF NOT EXISTS rsvp_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invitation_id INTEGER NOT NULL,
  previous_response TEXT,
  new_response TEXT NOT NULL,
  previous_count INTEGER,
  new_count INTEGER NOT NULL DEFAULT 0,
  changed_by TEXT NOT NULL,
  notes TEXT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rsvp_history_invitation ON rsvp_history(invitation_id);
