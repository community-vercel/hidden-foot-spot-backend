-- Password reset: reuse the 6-digit email code table with a purpose column so
-- signup verification codes and password reset codes stay separate.

ALTER TABLE email_verification_codes
  ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'email_verification';

CREATE INDEX IF NOT EXISTS email_verification_codes_user_purpose_idx
  ON email_verification_codes (user_id, purpose, created_at DESC);
