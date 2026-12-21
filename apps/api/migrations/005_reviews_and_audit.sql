CREATE TABLE IF NOT EXISTS review_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL,
  change_id UUID NOT NULL,
  reviewer_id UUID NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT review_decisions_change_same_org_fk
    FOREIGN KEY (organisation_id, change_id)
    REFERENCES detected_changes(organisation_id, id)
    ON DELETE CASCADE,
  CONSTRAINT review_decisions_reviewer_same_org_fk
    FOREIGN KEY (organisation_id, reviewer_id)
    REFERENCES users(organisation_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_review_decisions_change
  ON review_decisions (organisation_id, change_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  actor_id UUID,
  event_type TEXT NOT NULL CHECK (char_length(trim(event_type)) > 0),
  target_type TEXT NOT NULL CHECK (char_length(trim(target_type)) > 0),
  target_reference TEXT NOT NULL CHECK (char_length(trim(target_reference)) > 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_logs_actor_same_org_fk
    FOREIGN KEY (organisation_id, actor_id)
    REFERENCES users(organisation_id, id)
    ON DELETE SET NULL (actor_id)
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
  ON audit_logs (organisation_id, created_at DESC);
