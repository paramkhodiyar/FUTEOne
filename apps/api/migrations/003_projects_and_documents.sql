-- 003_projects_and_documents.sql
-- Multi-tenant projects and immutable uploaded document versions.
-- Composite foreign keys guarantee versions and uploaders always belong to the same organisation.

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT projects_org_slug_unique UNIQUE (organisation_id, slug),
  CONSTRAINT projects_org_id_id_unique UNIQUE (organisation_id, id)
);

CREATE INDEX IF NOT EXISTS idx_projects_organisation_id ON projects (organisation_id);

CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL,
  project_id UUID NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  file_name TEXT NOT NULL CHECK (char_length(trim(file_name)) > 0),
  mime_type TEXT NOT NULL CHECK (mime_type IN ('text/plain', 'application/pdf')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL CHECK (char_length(sha256) = 64),
  storage_key TEXT NOT NULL UNIQUE CHECK (char_length(trim(storage_key)) > 0),
  extracted_text TEXT NOT NULL,
  uploaded_by_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT document_versions_project_version_unique UNIQUE (project_id, version_number),
  CONSTRAINT document_versions_org_project_id_unique UNIQUE (organisation_id, project_id, id),
  CONSTRAINT document_versions_project_same_org_fk
    FOREIGN KEY (organisation_id, project_id)
    REFERENCES projects(organisation_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT document_versions_uploader_same_org_fk
    FOREIGN KEY (organisation_id, uploaded_by_id)
    REFERENCES users(organisation_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_document_versions_org_project
  ON document_versions (organisation_id, project_id, version_number DESC);
