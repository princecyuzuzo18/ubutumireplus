CREATE TABLE IF NOT EXISTS event_websites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL UNIQUE,
  organization_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  custom_title TEXT NOT NULL,
  cover_image_url TEXT,
  host_info TEXT,
  description TEXT,
  venue_name TEXT,
  directions_text TEXT,
  directions_url TEXT,
  programme_json TEXT NOT NULL DEFAULT '[]',
  dress_code TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  sections_json TEXT NOT NULL DEFAULT '{}',
  theme_json TEXT NOT NULL DEFAULT '{}',
  is_published INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_websites_slug ON event_websites(slug);
CREATE INDEX IF NOT EXISTS idx_event_websites_org ON event_websites(organization_id);

CREATE TABLE IF NOT EXISTS event_announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_website_id INTEGER NOT NULL,
  organization_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (event_website_id) REFERENCES event_websites(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_announcements_site ON event_announcements(event_website_id);

CREATE TABLE IF NOT EXISTS event_website_rsvps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_website_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  organization_id INTEGER NOT NULL,
  guest_name TEXT NOT NULL,
  guest_email TEXT,
  guest_phone TEXT,
  attendee_count INTEGER NOT NULL DEFAULT 1,
  message TEXT,
  response TEXT NOT NULL DEFAULT 'confirmed' CHECK (response IN ('confirmed', 'declined')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (event_website_id) REFERENCES event_websites(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_website_rsvps_event ON event_website_rsvps(event_id);
