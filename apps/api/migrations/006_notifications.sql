CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL,
  user_id UUID NOT NULL,
  change_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('CHANGE_APPROVED')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  body TEXT NOT NULL CHECK (char_length(trim(body)) > 0),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notifications_user_same_org_fk
    FOREIGN KEY (organisation_id, user_id)
    REFERENCES users(organisation_id, id)
    ON DELETE CASCADE,
  CONSTRAINT notifications_change_same_org_fk
    FOREIGN KEY (organisation_id, change_id)
    REFERENCES detected_changes(organisation_id, id)
    ON DELETE CASCADE,
  CONSTRAINT notifications_unique_user_change_type
    UNIQUE (user_id, change_id, type)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (organisation_id, user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (organisation_id, user_id)
  WHERE read_at IS NULL;
