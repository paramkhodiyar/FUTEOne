-- 010_reapproval_priority.sql
-- Add 1-3 rework priority (1 = highest) and optional designer rework note for reapprovals.

ALTER TABLE detected_changes
  ADD COLUMN IF NOT EXISTS priority SMALLINT NOT NULL DEFAULT 3 CHECK (priority IN (1, 2, 3)),
  ADD COLUMN IF NOT EXISTS designer_note TEXT;

CREATE INDEX IF NOT EXISTS idx_detected_changes_reapproval_priority
  ON detected_changes (organisation_id, review_status, closed_at, priority ASC, resolved_at ASC, created_at ASC);
