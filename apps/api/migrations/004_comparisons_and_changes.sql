-- 004_comparisons_and_changes.sql
-- Comparisons between two versions of the SAME project and organisation,
-- plus validated detected changes queued for human review.

CREATE TABLE IF NOT EXISTS comparisons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL,
  project_id UUID NOT NULL,
  old_version_id UUID NOT NULL,
  new_version_id UUID NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
  summary TEXT,
  diff_lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_model TEXT,
  error_code TEXT,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_by_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT comparisons_different_versions CHECK (old_version_id <> new_version_id),
  CONSTRAINT comparisons_unique_pair UNIQUE (project_id, old_version_id, new_version_id),
  CONSTRAINT comparisons_org_project_id_unique UNIQUE (organisation_id, project_id, id),
  CONSTRAINT comparisons_project_same_org_fk
    FOREIGN KEY (organisation_id, project_id)
    REFERENCES projects(organisation_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT comparisons_old_version_same_project_fk
    FOREIGN KEY (organisation_id, project_id, old_version_id)
    REFERENCES document_versions(organisation_id, project_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT comparisons_new_version_same_project_fk
    FOREIGN KEY (organisation_id, project_id, new_version_id)
    REFERENCES document_versions(organisation_id, project_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT comparisons_creator_same_org_fk
    FOREIGN KEY (organisation_id, created_by_id)
    REFERENCES users(organisation_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_comparisons_org_project
  ON comparisons (organisation_id, project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS detected_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL,
  project_id UUID NOT NULL,
  comparison_id UUID NOT NULL,
  field TEXT NOT NULL CHECK (char_length(trim(field)) > 0),
  change_kind TEXT NOT NULL CHECK (change_kind IN ('ADDED', 'REMOVED', 'MODIFIED')),
  old_value TEXT,
  new_value TEXT,
  evidence_old TEXT NOT NULL DEFAULT '',
  evidence_new TEXT NOT NULL DEFAULT '',
  evidence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  affected_departments TEXT[] NOT NULL CHECK (array_length(affected_departments, 1) >= 1),
  suggested_action TEXT NOT NULL CHECK (char_length(trim(suggested_action)) > 0),
  impact_type TEXT NOT NULL CHECK (impact_type IN ('EXPLICIT', 'INFERRED')),
  review_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT detected_changes_org_id_unique UNIQUE (organisation_id, id),
  CONSTRAINT detected_changes_comparison_same_project_fk
    FOREIGN KEY (organisation_id, project_id, comparison_id)
    REFERENCES comparisons(organisation_id, project_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_detected_changes_org_status
  ON detected_changes (organisation_id, review_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_detected_changes_comparison
  ON detected_changes (organisation_id, comparison_id);
