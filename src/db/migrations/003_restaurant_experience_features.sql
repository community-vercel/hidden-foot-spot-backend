-- ===========================================================================
-- Hidden Food Spots - restaurant experience & creator features
-- Social proof, gallery moderation, X-Factor badges, tasting menus,
-- dietary tags, communication channels, capacity management and direct
-- pay-on-site model.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Restaurant lifecycle: DRAFT during setup, PENDING after submission
-- ---------------------------------------------------------------------------
ALTER TABLE restaurants DROP CONSTRAINT IF EXISTS restaurants_status_check;
ALTER TABLE restaurants
  ADD CONSTRAINT restaurants_status_check
  CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'suspended'));

-- ---------------------------------------------------------------------------
-- Social media, social proof, creator features, X-Factors, channels
-- ---------------------------------------------------------------------------
ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS social_facebook_url TEXT,
  ADD COLUMN IF NOT EXISTS social_instagram_url TEXT,
  ADD COLUMN IF NOT EXISTS social_tiktok_url TEXT,
  ADD COLUMN IF NOT EXISTS viral_video_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS influencer_review_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS best_photo_spot TEXT,
  ADD COLUMN IF NOT EXISTS signature_dish_id UUID
    REFERENCES menu_items (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS creator_table_available BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS creator_table_conditions TEXT,
  ADD COLUMN IF NOT EXISTS x_factors TEXT[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS whatsapp_number VARCHAR(40),
  ADD COLUMN IF NOT EXISTS zalo_number VARCHAR(80),
  ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(20) NOT NULL DEFAULT 'pay_on_site'
    CONSTRAINT restaurants_payment_mode_check CHECK (payment_mode IN ('pay_on_site'));

-- ---------------------------------------------------------------------------
-- Photo gallery categories + guest photo moderation
-- Canonical categories:
--   cover, atmosphere, dishes, tasting_dishes, interior, menu_photos,
--   x_factor, guest
-- Legacy values (gallery, food, event) stay valid for existing rows.
-- ---------------------------------------------------------------------------
ALTER TABLE restaurant_photos DROP CONSTRAINT IF EXISTS restaurant_photos_category_check;
ALTER TABLE restaurant_photos
  ADD CONSTRAINT restaurant_photos_category_check
  CHECK (category IN (
    'cover', 'atmosphere', 'dishes', 'tasting_dishes', 'interior',
    'menu_photos', 'x_factor', 'guest', 'gallery', 'food', 'event'
  ));

ALTER TABLE restaurant_photos
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(20) NOT NULL DEFAULT 'approved'
    CONSTRAINT restaurant_photos_moderation_check
    CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'owner'
    CONSTRAINT restaurant_photos_source_check CHECK (source IN ('owner', 'guest')),
  ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS moderation_note TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS restaurant_photos_moderation_idx
  ON restaurant_photos (moderation_status, source, created_at DESC);

-- ---------------------------------------------------------------------------
-- Menu items: signature flag, dietary preferences and allergy notes
-- ---------------------------------------------------------------------------
ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS is_signature BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_vegetarian BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_vegan BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_gluten_free BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_nut_free BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS dietary_notes TEXT;

-- Default new menu prices to VND for the Da Nang pilot.
ALTER TABLE menu_items ALTER COLUMN currency SET DEFAULT 'VND';

-- ---------------------------------------------------------------------------
-- Tasting / fixed menus
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasting_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants (id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  price_vnd NUMERIC(12, 0) NOT NULL DEFAULT 0
    CONSTRAINT tasting_menus_price_check CHECK (price_vnd >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'VND',
  welcome_drink_included BOOLEAN NOT NULL DEFAULT FALSE,
  welcome_drink_description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  available_days SMALLINT[] NOT NULL DEFAULT '{}'::smallint[],
  available_from DATE,
  available_until DATE,
  min_guests INTEGER NOT NULL DEFAULT 1
    CONSTRAINT tasting_menus_min_guests_check CHECK (min_guests > 0),
  max_guests INTEGER NOT NULL DEFAULT 10
    CONSTRAINT tasting_menus_max_guests_check CHECK (max_guests >= min_guests),
  dietary_notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS tasting_menus_restaurant_idx
  ON tasting_menus (restaurant_id, sort_order);

CREATE TRIGGER tasting_menus_updated_at
  BEFORE UPDATE ON tasting_menus
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS tasting_menu_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tasting_menu_id UUID NOT NULL REFERENCES tasting_menus (id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  course_type VARCHAR(30) NOT NULL DEFAULT 'course'
    CONSTRAINT tasting_menu_courses_type_check
    CHECK (course_type IN ('welcome', 'amuse', 'starter', 'main', 'dessert', 'drink', 'course', 'other')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  dietary_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS tasting_menu_courses_menu_idx
  ON tasting_menu_courses (tasting_menu_id, sort_order);

CREATE TRIGGER tasting_menu_courses_updated_at
  BEFORE UPDATE ON tasting_menu_courses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Reservation capacity: seats and/or tables per slot
-- Pending bookings consume capacity unless pending_blocks_capacity is false.
-- ---------------------------------------------------------------------------
ALTER TABLE reservation_settings
  ADD COLUMN IF NOT EXISTS max_tables_per_slot INTEGER NOT NULL DEFAULT 10
    CONSTRAINT reservation_settings_tables_check CHECK (max_tables_per_slot > 0),
  ADD COLUMN IF NOT EXISTS capacity_basis VARCHAR(10) NOT NULL DEFAULT 'seats'
    CONSTRAINT reservation_settings_capacity_basis_check
    CHECK (capacity_basis IN ('seats', 'tables')),
  ADD COLUMN IF NOT EXISTS pending_blocks_capacity BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS tables_count SMALLINT NOT NULL DEFAULT 1
    CONSTRAINT reservations_tables_count_check CHECK (tables_count > 0);
