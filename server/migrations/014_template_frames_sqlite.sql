-- Universal editable frame engine metadata and guest personalization storage.
-- Existing templates, designs, favorites, usage and snapshots are reused.

ALTER TABLE templates ADD COLUMN frame_schema_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS invitation_personalizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  invitation_id INTEGER,
  guest_name TEXT,
  family_name TEXT,
  qr_visible INTEGER NOT NULL DEFAULT 1,
  data_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_personalizations_event ON invitation_personalizations(event_id);
CREATE INDEX IF NOT EXISTS idx_personalizations_invitation ON invitation_personalizations(invitation_id);
