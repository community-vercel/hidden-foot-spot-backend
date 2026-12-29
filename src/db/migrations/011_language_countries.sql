-- Maps a country (ISO 3166-1 alpha-2) to the language the apps pick when the
-- user has no saved manual language choice. Admins can edit this mapping.
CREATE TABLE IF NOT EXISTS language_countries (
  country_code VARCHAR(2) PRIMARY KEY,
  language_code VARCHAR(10) NOT NULL
    REFERENCES supported_languages (code) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS language_countries_language_idx
  ON language_countries (language_code);

-- Default mapping for the initial languages. Only rows whose language exists
-- are inserted, so a custom database without a language stays valid.
INSERT INTO language_countries (country_code, language_code)
SELECT c.country_code, c.language_code
FROM (
  VALUES
    ('PT', 'pt'), ('BR', 'pt'), ('AO', 'pt'), ('MZ', 'pt'), ('CV', 'pt'),
    ('GW', 'pt'), ('ST', 'pt'), ('TL', 'pt'),
    ('ES', 'es'), ('MX', 'es'), ('AR', 'es'), ('CO', 'es'), ('CL', 'es'),
    ('PE', 'es'), ('VE', 'es'), ('EC', 'es'), ('GT', 'es'), ('CU', 'es'),
    ('BO', 'es'), ('DO', 'es'), ('HN', 'es'), ('PY', 'es'), ('SV', 'es'),
    ('NI', 'es'), ('CR', 'es'), ('PA', 'es'), ('UY', 'es'), ('PR', 'es'),
    ('GQ', 'es'),
    ('FR', 'fr'), ('BE', 'fr'), ('LU', 'fr'), ('MC', 'fr'), ('SN', 'fr'),
    ('CI', 'fr'), ('CM', 'fr'), ('ML', 'fr'), ('BF', 'fr'), ('NE', 'fr'),
    ('TG', 'fr'), ('BJ', 'fr'), ('MG', 'fr'), ('CD', 'fr'), ('CG', 'fr'),
    ('GA', 'fr'), ('HT', 'fr'), ('RE', 'fr'), ('GP', 'fr'), ('MQ', 'fr'),
    ('GF', 'fr'), ('NC', 'fr'), ('PF', 'fr'), ('DJ', 'fr'), ('TD', 'fr'),
    ('MR', 'fr'), ('SC', 'fr'),
    ('DE', 'de'), ('AT', 'de'), ('CH', 'de'), ('LI', 'de'),
    ('NL', 'nl'), ('AW', 'nl'), ('CW', 'nl'), ('SX', 'nl'), ('SR', 'nl'),
    ('BQ', 'nl'),
    ('VN', 'vi'),
    ('TH', 'th'),
    ('KH', 'km'),
    ('LA', 'lo'),
    ('CN', 'zh'), ('TW', 'zh'), ('HK', 'zh'), ('MO', 'zh'),
    ('US', 'en'), ('GB', 'en'), ('AU', 'en'), ('CA', 'en'), ('NZ', 'en'),
    ('IE', 'en'), ('SG', 'en'), ('ZA', 'en'), ('IN', 'en'), ('PH', 'en'),
    ('NG', 'en'), ('KE', 'en'), ('GH', 'en'), ('MY', 'en'), ('PK', 'en'),
    ('BD', 'en'), ('LK', 'en'), ('MT', 'en'), ('CY', 'en'), ('JM', 'en'),
    ('TT', 'en'), ('BS', 'en'), ('BB', 'en'), ('BZ', 'en'), ('GY', 'en'),
    ('NA', 'en'), ('BW', 'en'), ('ZW', 'en'), ('ZM', 'en'), ('UG', 'en'),
    ('TZ', 'en'), ('RW', 'en'), ('MU', 'en'), ('FJ', 'en'), ('PG', 'en')
) AS c(country_code, language_code)
JOIN supported_languages sl ON sl.code = c.language_code
ON CONFLICT (country_code) DO NOTHING;
