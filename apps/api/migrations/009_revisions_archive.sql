-- 009_revisions_archive.sql
-- Track corrected version uploads and closed/archived status on rejected changes.

ALTER TABLE detected_changes
  ADD COLUMN IF NOT EXISTS resolved_by_version_id UUID,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'detected_changes_resolved_version_same_project_fk'
  ) THEN
    ALTER TABLE detected_changes
      ADD CONSTRAINT detected_changes_resolved_version_same_project_fk
      FOREIGN KEY (organisation_id, project_id, resolved_by_version_id)
      REFERENCES document_versions(organisation_id, project_id, id)
      ON DELETE SET NULL (resolved_by_version_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_detected_changes_org_closed
  ON detected_changes (organisation_id, review_status, closed_at, updated_at DESC);
