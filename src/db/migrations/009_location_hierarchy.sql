-- ===========================================================================
-- 009_location_hierarchy.sql - Location hierarchy for Auto-Scout module
-- ===========================================================================

-- Countries table
CREATE TABLE locations_countries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(10) NOT NULL,
  name_official VARCHAR(200) NOT NULL,
  name_search_en VARCHAR(200) NOT NULL DEFAULT '',
  default_review_language VARCHAR(10) NOT NULL DEFAULT 'en',
  default_chat_app VARCHAR(50) NOT NULL DEFAULT 'messaging',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT locations_countries_code_unique UNIQUE (code)
);

CREATE INDEX locations_countries_active_idx ON locations_countries (is_active, sort_order);
CREATE INDEX locations_countries_search_idx ON locations_countries (name_search_en);

-- Provinces/Regions table
CREATE TABLE locations_provinces_regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id UUID NOT NULL REFERENCES locations_countries (id) ON DELETE CASCADE,
  name_official VARCHAR(200) NOT NULL,
  name_search_en VARCHAR(200) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX locations_provinces_regions_country_idx ON locations_provinces_regions (country_id);
CREATE INDEX locations_provinces_regions_active_idx ON locations_provinces_regions (is_active, sort_order);

-- Cities table
CREATE TABLE locations_cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  province_id UUID NOT NULL REFERENCES locations_provinces_regions (id) ON DELETE CASCADE,
  name_official VARCHAR(200) NOT NULL,
  name_search_en VARCHAR(200) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX locations_cities_province_idx ON locations_cities (province_id);
CREATE INDEX locations_cities_active_idx ON locations_cities (is_active, sort_order);

-- Neighborhoods / Districts table
CREATE TABLE locations_neighborhoods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES locations_cities (id) ON DELETE CASCADE,
  name_official VARCHAR(200) NOT NULL,
  name_search_en VARCHAR(200) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CONSTRAINT locations_neighborhoods_status_check
    CHECK (status IN ('pending', 'approved', 'rejected')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX locations_neighborhoods_city_idx ON locations_neighborhoods (city_id);
CREATE INDEX locations_neighborhoods_status_idx ON locations_neighborhoods (status);
CREATE INDEX locations_neighborhoods_active_idx ON locations_neighborhoods (is_active, sort_order);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER locations_countries_updated_at
  BEFORE UPDATE ON locations_countries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER locations_provinces_regions_updated_at
  BEFORE UPDATE ON locations_provinces_regions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER locations_cities_updated_at
  BEFORE UPDATE ON locations_cities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER locations_neighborhoods_updated_at
  BEFORE UPDATE ON locations_neighborhoods
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
