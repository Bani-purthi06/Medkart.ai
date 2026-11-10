-- Phase 2: search aliases, multi-salt map, platform fetch settings, richer price/medicine fields. Safe to re-run.

CREATE TABLE IF NOT EXISTS medicine_aliases (
  id BIGSERIAL PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicine_aliases ON medicine_aliases (medicine_id, LOWER(alias));
CREATE INDEX IF NOT EXISTS idx_medicine_aliases_alias ON medicine_aliases (LOWER(alias));

CREATE TABLE IF NOT EXISTS medicine_salt_map (
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  salt_id BIGINT NOT NULL REFERENCES salts(id) ON DELETE CASCADE,
  PRIMARY KEY (medicine_id, salt_id)
);

ALTER TABLE platforms
  ADD COLUMN IF NOT EXISTS fetch_mode TEXT NOT NULL DEFAULT 'static' CHECK (fetch_mode IN ('static', 'browser'));

ALTER TABLE prices ADD COLUMN IF NOT EXISTS delivery_eta TEXT;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS use_case TEXT;

-- Backfill: every medicine's single salt becomes a salt-map row; brand names become search aliases.
INSERT INTO medicine_salt_map (medicine_id, salt_id)
SELECT id, salt_id FROM medicines WHERE salt_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO medicine_aliases (medicine_id, alias)
SELECT id, brand_name FROM medicines WHERE brand_name IS NOT NULL AND LOWER(brand_name) <> LOWER(medicine_name)
ON CONFLICT DO NOTHING;

INSERT INTO medicine_aliases (medicine_id, alias)
SELECT m.id, 'Acetaminophen ' || m.strength_num || ' Tablet'
FROM (SELECT id, substring(medicine_name from '[0-9]+') AS strength_num FROM medicines WHERE medicine_name ILIKE 'Paracetamol%') m
ON CONFLICT DO NOTHING;
