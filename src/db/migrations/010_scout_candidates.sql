-- ===========================================================================
-- 010_scout_candidates.sql - Scout candidates and scouting jobs
-- ===========================================================================

-- Scouting jobs table
CREATE TABLE scouting_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID REFERENCES users (id) ON DELETE SET NULL,
  country_id UUID REFERENCES locations_countries (id) ON DELETE SET NULL,
  province_id UUID REFERENCES locations_provinces_regions (id) ON DELETE SET NULL,
  city_id UUID REFERENCES locations_cities (id) ON DELETE SET NULL,
  requested_count INTEGER NOT NULL DEFAULT 10
    CONSTRAINT scouting_jobs_count_check CHECK (requested_count > 0),
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CONSTRAINT scouting_jobs_status_check
    CHECK (status IN ('pending', 'processing', 'completed', 'partially_completed', 'failed', 'cancelled')),
  total_requested INTEGER NOT NULL DEFAULT 0,
  restaurants_discovered INTEGER NOT NULL DEFAULT 0,
  successfully_processed INTEGER NOT NULL DEFAULT 0,
  duplicates_skipped INTEGER NOT NULL DEFAULT 0,
  failed_records INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX scouting_jobs_created_by_idx ON scouting_jobs (created_by);
CREATE INDEX scouting_jobs_status_idx ON scouting_jobs (status);
CREATE INDEX scouting_jobs_created_at_idx ON scouting_jobs (created_at DESC);

CREATE TRIGGER scouting_jobs_updated_at
  BEFORE UPDATE ON scouting_jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Scout candidates table
CREATE TABLE scout_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scouting_job_id UUID REFERENCES scouting_jobs (id) ON DELETE SET NULL,
  google_place_id VARCHAR(255),
  restaurant_name VARCHAR(200) NOT NULL,
  address TEXT,
  postal_code VARCHAR(30),
  country_id UUID REFERENCES locations_countries (id) ON DELETE SET NULL,
  province_id UUID REFERENCES locations_provinces_regions (id) ON DELETE SET NULL,
  city_id UUID REFERENCES locations_cities (id) ON DELETE SET NULL,
  neighborhood_id UUID REFERENCES locations_neighborhoods (id) ON DELETE SET NULL,
  cuisine_type VARCHAR(255),
  meal_times VARCHAR(255),
  opening_hours JSONB,
  google_rating NUMERIC(2, 1),
  phone_reservation VARCHAR(40),
  public_email VARCHAR(255),
  official_website TEXT,
  youtube_video_link TEXT,
  google_maps_link TEXT,
  wow_factor_categories TEXT[],
  hero_dish_signature TEXT,
  onboarding_status VARCHAR(30) NOT NULL DEFAULT 'new'
    CONSTRAINT scout_candidates_status_check
    CHECK (onboarding_status IN ('new', 'interesting', 'archived', 'imported')),
  score INTEGER NOT NULL DEFAULT 0
    CONSTRAINT scout_candidates_score_check CHECK (score BETWEEN -5 AND 5),
  archive_reason TEXT,
  admin_notes TEXT,
  missing_fields TEXT[],
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  admin_email VARCHAR(255),
  seating_capacity INTEGER,
  meal_times_detail TEXT,
  nearby_landmark_distance TEXT,
  accessibility_comfort TEXT,
  vibe_group_type TEXT,
  payment_methods TEXT[],
  dietary_allergy_options TEXT[],
  alcohol_drink_policy TEXT,
  peak_best_photo_hours TEXT,
  reservation_group_policy TEXT,
  ai_evaluation TEXT,
  ai_evidence JSONB,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_of_restaurant_id UUID REFERENCES restaurants (id) ON DELETE SET NULL,
  imported_restaurant_id UUID REFERENCES restaurants (id) ON DELETE SET NULL,
  imported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Unique constraint on google_place_id for deduplication
CREATE UNIQUE INDEX scout_candidates_google_place_id_unique
  ON scout_candidates (google_place_id) WHERE google_place_id IS NOT NULL;

CREATE INDEX scout_candidates_job_idx ON scout_candidates (scouting_job_id);
CREATE INDEX scout_candidates_status_idx ON scout_candidates (onboarding_status);
CREATE INDEX scout_candidates_score_idx ON scout_candidates (score);
CREATE INDEX scout_candidates_place_id_idx ON scout_candidates (google_place_id);
CREATE INDEX scout_candidates_imported_idx ON scout_candidates (imported_restaurant_id);

-- Normalized name + address index for fallback dedup
CREATE INDEX scout_candidates_name_lower_idx ON scout_candidates (LOWER(restaurant_name));
CREATE INDEX scout_candidates_name_address_idx ON scout_candidates (LOWER(restaurant_name), LOWER(address));

CREATE TRIGGER scout_candidates_updated_at
  BEFORE UPDATE ON scout_candidates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Add location FK columns to restaurants if not present (for integration)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'country_id'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN country_id UUID REFERENCES locations_countries (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'province_id'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN province_id UUID REFERENCES locations_provinces_regions (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'city_id'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN city_id UUID REFERENCES locations_cities (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'neighborhood_id'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN neighborhood_id UUID REFERENCES locations_neighborhoods (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'google_review_count'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN google_review_count INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'restaurants' AND column_name = 'google_place_id'
  ) THEN
    ALTER TABLE restaurants ADD COLUMN google_place_id VARCHAR(255);
  END IF;
END $$;
