-- Google sign-in: store the Google account id on the user.
-- A Google account has no password, so password_hash is replaced by a random
-- value at sign-up time (the column stays NOT NULL for email/password login).

ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
  ON users (google_id) WHERE google_id IS NOT NULL;
