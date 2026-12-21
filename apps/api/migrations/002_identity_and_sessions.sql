-- 002_identity_and_sessions.sql
-- Multi-tenant user accounts and server-managed sessions.
-- Composite uniqueness and foreign keys enforce tenant boundaries in PostgreSQL itself.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES organisations(id) ON DELETE RESTRICT,
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(trim(email)) > 3),
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) > 0),
  password_hash TEXT NOT NULL CHECK (char_length(password_hash) > 0),
  role TEXT NOT NULL CHECK (role IN ('DESIGNER', 'REVIEWER', 'MARKETING', 'SALES')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Allows child tables to enforce matching organisation_id via composite foreign key.
  CONSTRAINT users_org_id_id_unique UNIQUE (organisation_id, id)
);

CREATE INDEX IF NOT EXISTS idx_users_organisation_role ON users (organisation_id, role);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- SHA-256 hash of the opaque cookie token (never store plaintext session tokens).
  token_hash TEXT NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  user_id UUID NOT NULL,
  organisation_id UUID NOT NULL,
  csrf_token TEXT NOT NULL CHECK (char_length(csrf_token) >= 32),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sessions_user_same_org_fk
    FOREIGN KEY (organisation_id, user_id)
    REFERENCES users(organisation_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_active_lookup
  ON sessions (token_hash)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
