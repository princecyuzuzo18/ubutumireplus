-- Phase 1: database-backed reminder schedules, idempotent job queue and delivery attempts.
-- These tables are additive only; no existing table or row is modified or removed.

CREATE TABLE IF NOT EXISTS reminder_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  type_code TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'guest' CHECK (audience IN ('guest', 'organizer')),
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms', 'whatsapp', 'in_app')),
  offset_days INTEGER NOT NULL DEFAULT 0,
  send_time TEXT NOT NULL DEFAULT '09:00',
  enabled INTEGER NOT NULL DEFAULT 1,
  subject_en TEXT,
  subject_rw TEXT,
  body_en TEXT,
  body_rw TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, type_code),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reminder_schedules_event ON reminder_schedules(event_id);

CREATE TABLE IF NOT EXISTS reminder_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  schedule_id INTEGER,
  invitation_id INTEGER,
  guest_id INTEGER,
  user_id INTEGER,
  type_code TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('guest', 'organizer')),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp', 'in_app')),
  recipient TEXT NOT NULL,
  subject TEXT,
  body TEXT,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'rw')),
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'sent', 'delivered', 'failed', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_attempt_at TEXT NOT NULL DEFAULT (datetime('now')),
  due_at TEXT NOT NULL DEFAULT (datetime('now')),
  provider TEXT,
  provider_reference TEXT,
  last_error TEXT,
  sent_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (schedule_id) REFERENCES reminder_schedules(id) ON DELETE SET NULL,
  FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
  FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reminder_jobs_due ON reminder_jobs(status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_reminder_jobs_event ON reminder_jobs(event_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reminder_jobs_invitation ON reminder_jobs(invitation_id);

CREATE TABLE IF NOT EXISTS reminder_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL,
  attempt_number INTEGER NOT NULL,
  provider TEXT,
  channel TEXT,
  status TEXT NOT NULL CHECK (status IN ('sent', 'delivered', 'failed')),
  provider_reference TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (job_id) REFERENCES reminder_jobs(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reminder_attempts_job ON reminder_attempts(job_id, attempt_number);

CREATE TABLE IF NOT EXISTS reminder_preferences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  invitation_id INTEGER NOT NULL,
  guest_id INTEGER NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms', 'whatsapp', 'in_app')),
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'rw')),
  enabled INTEGER NOT NULL DEFAULT 1,
  opted_out_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (invitation_id, channel),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
  FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reminder_prefs_event ON reminder_preferences(event_id);
