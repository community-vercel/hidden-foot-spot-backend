-- ===========================================================================
-- Hidden Food Spots - initial schema
-- ===========================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- Shared updated_at trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- Languages (interface + content locales)
-- ---------------------------------------------------------------------------
CREATE TABLE supported_languages (
  code VARCHAR(10) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  native_name VARCHAR(80) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX supported_languages_single_default
  ON supported_languages (is_default) WHERE is_default = TRUE;

CREATE TRIGGER supported_languages_updated_at
  BEFORE UPDATE ON supported_languages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(40),
  role VARCHAR(20) NOT NULL DEFAULT 'customer'
    CONSTRAINT users_role_check CHECK (role IN ('customer', 'owner', 'admin')),
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CONSTRAINT users_status_check CHECK (status IN ('active', 'suspended')),
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'en'
    REFERENCES supported_languages (code) ON UPDATE CASCADE,
  avatar_url TEXT,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE INDEX users_role_idx ON users (role);
CREATE INDEX users_status_idx ON users (status);
CREATE INDEX users_created_at_idx ON users (created_at DESC);

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Refresh tokens (hashed, rotating)
-- ---------------------------------------------------------------------------
CREATE TABLE refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address VARCHAR(64),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_expires_idx ON refresh_tokens (expires_at);

-- ---------------------------------------------------------------------------
-- Cuisines / food categories
-- ---------------------------------------------------------------------------
CREATE TABLE cuisines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  description TEXT,
  icon_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX cuisines_active_idx ON cuisines (is_active, sort_order);

CREATE TRIGGER cuisines_updated_at
  BEFORE UPDATE ON cuisines
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Restaurants
-- ---------------------------------------------------------------------------
CREATE TABLE restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  description TEXT,
  country_of_origin VARCHAR(100),
  address_line VARCHAR(255),
  city VARCHAR(120),
  state VARCHAR(120),
  country VARCHAR(120),
  postal_code VARCHAR(30),
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  google_maps_url TEXT,
  google_place_id VARCHAR(255),
  google_rating NUMERIC(2, 1)
    CONSTRAINT restaurants_google_rating_check
    CHECK (google_rating IS NULL OR (google_rating >= 0 AND google_rating <= 5)),
  google_review_count INTEGER NOT NULL DEFAULT 0
    CONSTRAINT restaurants_review_count_check CHECK (google_review_count >= 0),
  phone VARCHAR(40),
  email VARCHAR(255),
  website TEXT,
  price_range VARCHAR(4)
    CONSTRAINT restaurants_price_range_check
    CHECK (price_range IS NULL OR price_range IN ('$', '$$', '$$$', '$$$$')),
  cover_image_url TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CONSTRAINT restaurants_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  reservation_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX restaurants_owner_idx ON restaurants (owner_id);
CREATE INDEX restaurants_status_idx ON restaurants (status);
CREATE INDEX restaurants_city_idx ON restaurants (LOWER(city));
CREATE INDEX restaurants_country_idx ON restaurants (LOWER(country));
CREATE INDEX restaurants_featured_idx ON restaurants (is_featured) WHERE is_featured = TRUE;
CREATE INDEX restaurants_rating_idx ON restaurants (google_rating DESC NULLS LAST);
CREATE INDEX restaurants_name_trgm_idx ON restaurants USING GIN (name gin_trgm_ops);
CREATE INDEX restaurants_description_trgm_idx
  ON restaurants USING GIN (description gin_trgm_ops);

CREATE TRIGGER restaurants_updated_at
  BEFORE UPDATE ON restaurants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE restaurant_cuisines (
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  cuisine_id UUID NOT NULL REFERENCES cuisines (id) ON DELETE CASCADE,
  PRIMARY KEY (restaurant_id, cuisine_id)
);

CREATE INDEX restaurant_cuisines_cuisine_idx ON restaurant_cuisines (cuisine_id);

CREATE TABLE restaurant_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption VARCHAR(255),
  category VARCHAR(20) NOT NULL DEFAULT 'gallery'
    CONSTRAINT restaurant_photos_category_check
    CHECK (category IN ('cover', 'gallery', 'food', 'interior', 'event')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX restaurant_photos_restaurant_idx
  ON restaurant_photos (restaurant_id, sort_order);

CREATE TABLE opening_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL
    CONSTRAINT opening_hours_day_check CHECK (day_of_week BETWEEN 0 AND 6),
  open_time TIME,
  close_time TIME,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT opening_hours_unique_day UNIQUE (restaurant_id, day_of_week),
  CONSTRAINT opening_hours_time_check CHECK (
    is_closed = TRUE OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time)
  )
);

CREATE TABLE reservation_settings (
  restaurant_id UUID PRIMARY KEY REFERENCES restaurants (id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 30
    CONSTRAINT reservation_settings_duration_check CHECK (slot_duration_minutes BETWEEN 15 AND 240),
  max_guests_per_slot INTEGER NOT NULL DEFAULT 20
    CONSTRAINT reservation_settings_capacity_check CHECK (max_guests_per_slot > 0),
  min_notice_hours INTEGER NOT NULL DEFAULT 2
    CONSTRAINT reservation_settings_notice_check CHECK (min_notice_hours >= 0),
  advance_booking_days INTEGER NOT NULL DEFAULT 30
    CONSTRAINT reservation_settings_advance_check CHECK (advance_booking_days BETWEEN 1 AND 365),
  max_party_size INTEGER NOT NULL DEFAULT 12
    CONSTRAINT reservation_settings_party_check CHECK (max_party_size > 0),
  auto_confirm BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER reservation_settings_updated_at
  BEFORE UPDATE ON reservation_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Menus
-- ---------------------------------------------------------------------------
CREATE TABLE menu_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX menu_categories_restaurant_idx
  ON menu_categories (restaurant_id, sort_order);

CREATE TRIGGER menu_categories_updated_at
  BEFORE UPDATE ON menu_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES menu_categories (id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL DEFAULT 0
    CONSTRAINT menu_items_price_check CHECK (price >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  image_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX menu_items_restaurant_idx ON menu_items (restaurant_id, sort_order);
CREATE INDEX menu_items_category_idx ON menu_items (category_id, sort_order);
CREATE INDEX menu_items_name_trgm_idx ON menu_items USING GIN (name gin_trgm_ops);

CREATE TRIGGER menu_items_updated_at
  BEFORE UPDATE ON menu_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Customer preferences / favorites
-- ---------------------------------------------------------------------------
CREATE TABLE favorites (
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, restaurant_id)
);

CREATE INDEX favorites_restaurant_idx ON favorites (restaurant_id);

CREATE TABLE user_cuisine_preferences (
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  cuisine_id UUID NOT NULL REFERENCES cuisines (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, cuisine_id)
);

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  reservation_date DATE NOT NULL,
  reservation_time TIME NOT NULL,
  party_size SMALLINT NOT NULL
    CONSTRAINT reservations_party_size_check CHECK (party_size > 0 AND party_size <= 50),
  special_request TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CONSTRAINT reservations_status_check
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'completed')),
  owner_note TEXT,
  handled_by UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX reservations_customer_idx ON reservations (customer_id, created_at DESC);
CREATE INDEX reservations_restaurant_idx
  ON reservations (restaurant_id, reservation_date, reservation_time);
CREATE INDEX reservations_status_idx ON reservations (status);
CREATE INDEX reservations_code_idx ON reservations (code);

CREATE TRIGGER reservations_updated_at
  BEFORE UPDATE ON reservations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Events & tickets
-- ---------------------------------------------------------------------------
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL UNIQUE,
  description TEXT,
  cover_image_url TEXT,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME,
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CONSTRAINT events_status_check
    CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT events_time_check CHECK (end_time IS NULL OR end_time > start_time)
);

CREATE INDEX events_restaurant_idx ON events (restaurant_id);
CREATE INDEX events_date_idx ON events (event_date, start_time);
CREATE INDEX events_status_idx ON events (status);
CREATE INDEX events_slug_idx ON events (slug);

CREATE TRIGGER events_updated_at
  BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE event_ticket_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL DEFAULT 0
    CONSTRAINT event_ticket_types_price_check CHECK (price >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  quantity_total INTEGER NOT NULL DEFAULT 0
    CONSTRAINT event_ticket_types_total_check CHECK (quantity_total >= 0),
  quantity_sold INTEGER NOT NULL DEFAULT 0
    CONSTRAINT event_ticket_types_sold_check
    CHECK (quantity_sold >= 0 AND quantity_sold <= quantity_total),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX event_ticket_types_event_idx ON event_ticket_types (event_id, sort_order);

CREATE TRIGGER event_ticket_types_updated_at
  BEFORE UPDATE ON event_ticket_types
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE event_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) NOT NULL UNIQUE,
  event_id UUID NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CONSTRAINT event_bookings_status_check
    CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0
    CONSTRAINT event_bookings_total_check CHECK (total_amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
  special_request TEXT,
  owner_note TEXT,
  handled_by UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX event_bookings_customer_idx ON event_bookings (customer_id, created_at DESC);
CREATE INDEX event_bookings_event_idx ON event_bookings (event_id);
CREATE INDEX event_bookings_status_idx ON event_bookings (status);

CREATE TRIGGER event_bookings_updated_at
  BEFORE UPDATE ON event_bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE event_booking_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES event_bookings (id) ON DELETE CASCADE,
  ticket_type_id UUID REFERENCES event_ticket_types (id) ON DELETE SET NULL,
  ticket_name VARCHAR(120) NOT NULL,
  quantity INTEGER NOT NULL
    CONSTRAINT event_booking_items_quantity_check CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL
    CONSTRAINT event_booking_items_price_check CHECK (unit_price >= 0)
);

CREATE INDEX event_booking_items_booking_idx ON event_booking_items (booking_id);

-- ---------------------------------------------------------------------------
-- Reported issues
-- ---------------------------------------------------------------------------
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by UUID REFERENCES users (id) ON DELETE SET NULL,
  entity_type VARCHAR(30) NOT NULL
    CONSTRAINT reports_entity_type_check
    CHECK (entity_type IN ('restaurant', 'event', 'menu_item', 'user', 'other')),
  entity_id UUID,
  reason VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open'
    CONSTRAINT reports_status_check CHECK (status IN ('open', 'resolved', 'dismissed')),
  admin_note TEXT,
  resolved_by UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX reports_status_idx ON reports (status, created_at DESC);

CREATE TRIGGER reports_updated_at
  BEFORE UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Content translations cache (Google Cloud Translation / manual)
-- ---------------------------------------------------------------------------
CREATE TABLE translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  field VARCHAR(50) NOT NULL,
  locale VARCHAR(10) NOT NULL,
  text TEXT NOT NULL,
  source_hash VARCHAR(64),
  provider VARCHAR(30) NOT NULL DEFAULT 'manual'
    CONSTRAINT translations_provider_check
    CHECK (provider IN ('manual', 'google_cloud_translation')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT translations_unique_field UNIQUE (entity_type, entity_id, field, locale)
);

CREATE INDEX translations_lookup_idx
  ON translations (entity_type, entity_id, locale, field);
CREATE INDEX translations_locale_idx ON translations (locale);

CREATE TRIGGER translations_updated_at
  BEFORE UPDATE ON translations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Admin-managed homepage content
-- ---------------------------------------------------------------------------
CREATE TABLE content_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key VARCHAR(100) NOT NULL UNIQUE,
  title VARCHAR(200),
  content TEXT,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX content_blocks_active_idx ON content_blocks (is_active);

CREATE TRIGGER content_blocks_updated_at
  BEFORE UPDATE ON content_blocks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Admin audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users (id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50),
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX admin_audit_logs_actor_idx ON admin_audit_logs (actor_id);
CREATE INDEX admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC);
