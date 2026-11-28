CREATE TABLE IF NOT EXISTS service_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_rw TEXT NOT NULL,
  description_en TEXT,
  description_rw TEXT,
  icon_name TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_service_categories_active ON service_categories(is_active, sort_order);

CREATE TABLE IF NOT EXISTS service_providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_user_id INTEGER NOT NULL,
  organization_id INTEGER,
  category_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL,
  description_en TEXT,
  description_rw TEXT,
  location TEXT,
  phone TEXT,
  email TEXT,
  website_url TEXT,
  price_from_rwf INTEGER NOT NULL DEFAULT 0,
  cover_image_url TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
  FOREIGN KEY (category_id) REFERENCES service_categories(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_service_providers_category ON service_providers(category_id, status);
CREATE INDEX IF NOT EXISTS idx_service_providers_owner ON service_providers(owner_user_id);

CREATE TABLE IF NOT EXISTS service_portfolios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES service_providers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_service_portfolios_provider ON service_portfolios(provider_id, sort_order);

CREATE TABLE IF NOT EXISTS service_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  organizer_user_id INTEGER NOT NULL,
  event_id INTEGER,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'completed', 'cancelled')),
  provider_confirmed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES service_providers(id) ON DELETE CASCADE,
  FOREIGN KEY (organizer_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_service_bookings_provider ON service_bookings(provider_id, status);
CREATE INDEX IF NOT EXISTS idx_service_bookings_organizer ON service_bookings(organizer_user_id);

CREATE TABLE IF NOT EXISTS provider_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  author_user_id INTEGER NOT NULL,
  booking_id INTEGER NOT NULL UNIQUE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  is_verified_customer INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES service_providers(id) ON DELETE CASCADE,
  FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (booking_id) REFERENCES service_bookings(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_provider_reviews_provider ON provider_reviews(provider_id, is_verified_customer);

-- One verified-customer review per completed booking; no seed rows are inserted.
