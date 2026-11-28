CREATE TABLE IF NOT EXISTS event_team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  organization_id INTEGER NOT NULL,
  user_id INTEGER,
  invited_email TEXT,
  role TEXT NOT NULL CHECK (role IN ('event_manager', 'photographer', 'guest_manager', 'decoration_coordinator', 'finance_manager', 'checkin_staff')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'removed')),
  invitation_token TEXT UNIQUE,
  invitation_token_hash TEXT UNIQUE,
  invited_by INTEGER NOT NULL,
  joined_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_event_team_members_event ON event_team_members(event_id);
CREATE INDEX IF NOT EXISTS idx_event_team_members_user ON event_team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_event_team_members_email ON event_team_members(invited_email);
