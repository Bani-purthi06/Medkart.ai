-- Phase 1: organisations (B2B tenants) + role/org columns on users. Safe to re-run.

CREATE TABLE IF NOT EXISTS organisations (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  org_type TEXT NOT NULL DEFAULT 'other' CHECK (org_type IN ('insurer', 'hospital', 'other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'org_admin', 'platform_admin'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS org_id BIGINT REFERENCES organisations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_org_id ON users(org_id);
