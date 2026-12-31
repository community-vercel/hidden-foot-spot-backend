-- 013_broadcast_campaigns.sql - Admin broadcast campaigns sent to app users by push notification
CREATE TABLE IF NOT EXISTS broadcast_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(150) NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  audience VARCHAR(20) NOT NULL DEFAULT 'all',
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  created_by UUID REFERENCES users (id) ON DELETE SET NULL,
  sent_by UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT broadcast_campaigns_audience_check CHECK (audience IN ('all', 'customer', 'owner')),
  CONSTRAINT broadcast_campaigns_status_check CHECK (status IN ('draft', 'sent'))
);

CREATE INDEX IF NOT EXISTS broadcast_campaigns_status_idx ON broadcast_campaigns (status);
CREATE INDEX IF NOT EXISTS broadcast_campaigns_created_at_idx ON broadcast_campaigns (created_at DESC);
