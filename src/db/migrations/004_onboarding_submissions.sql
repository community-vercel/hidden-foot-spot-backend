-- ===========================================================================
-- Public onboarding form drafts (hiddenfoodspots.com/onboarding)
-- ===========================================================================
-- Each saved onboarding form is stored as a draft. The personal resume link
-- contains a random token; only its SHA-256 hash is stored here.
CREATE TABLE IF NOT EXISTS onboarding_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CONSTRAINT onboarding_submissions_status_check CHECK (status IN ('draft', 'submitted')),
  last_emailed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS onboarding_submissions_email_idx
  ON onboarding_submissions (LOWER(email));
CREATE INDEX IF NOT EXISTS onboarding_submissions_created_idx
  ON onboarding_submissions (created_at DESC);

DROP TRIGGER IF EXISTS onboarding_submissions_updated_at ON onboarding_submissions;
CREATE TRIGGER onboarding_submissions_updated_at
  BEFORE UPDATE ON onboarding_submissions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
