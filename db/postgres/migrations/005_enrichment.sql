-- Phase 4: NPPA ceilings, drug interactions, price anomalies, stock flag and price history. Safe to re-run.

CREATE TABLE IF NOT EXISTS nppa_price_ceiling (
  id BIGSERIAL PRIMARY KEY,
  salt_id BIGINT NOT NULL REFERENCES salts(id) ON DELETE CASCADE,
  strength TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  ceiling_per_unit NUMERIC(10,4) NOT NULL CHECK (ceiling_per_unit > 0),
  source TEXT NOT NULL,
  effective_date DATE,
  is_sample BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (salt_id, strength, dosage_form)
);

CREATE TABLE IF NOT EXISTS drug_interactions (
  id BIGSERIAL PRIMARY KEY,
  salt_a_id BIGINT NOT NULL REFERENCES salts(id) ON DELETE CASCADE,
  salt_b_id BIGINT NOT NULL REFERENCES salts(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'moderate', 'high')),
  effect TEXT NOT NULL,
  advice TEXT NOT NULL,
  source TEXT NOT NULL,
  verified_by TEXT,
  is_sample BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (salt_a_id < salt_b_id),
  UNIQUE (salt_a_id, salt_b_id)
);

CREATE TABLE IF NOT EXISTS interaction_warnings (
  interaction_id BIGINT NOT NULL REFERENCES drug_interactions(id) ON DELETE CASCADE,
  generator TEXT NOT NULL,
  warning TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (interaction_id, generator)
);

ALTER TABLE prices ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS price_anomalies (
  id BIGSERIAL PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  platform_id BIGINT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
  selling_price NUMERIC(10,2) NOT NULL,
  score NUMERIC(5,2) NOT NULL,
  above_ceiling BOOLEAN NOT NULL DEFAULT FALSE,
  explanation TEXT NOT NULL,
  contributions JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'confirmed', 'dismissed')),
  review_note TEXT,
  reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (medicine_id, platform_id, selling_price)
);

CREATE TABLE IF NOT EXISTS price_history (
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  platform_id BIGINT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
  selling_price NUMERIC(10,2) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_price_history ON price_history (medicine_id, recorded_at DESC);

CREATE OR REPLACE FUNCTION record_price_history() RETURNS trigger AS $$
BEGIN
  INSERT INTO price_history (medicine_id, platform_id, selling_price, recorded_at)
  VALUES (NEW.medicine_id, NEW.platform_id, NEW.selling_price, NEW.fetched_at);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_price_history ON prices;
CREATE TRIGGER trg_price_history AFTER INSERT OR UPDATE ON prices FOR EACH ROW EXECUTE FUNCTION record_price_history();

INSERT INTO price_history (medicine_id, platform_id, selling_price, recorded_at)
SELECT p.medicine_id, p.platform_id, p.selling_price, p.fetched_at FROM prices p
WHERE NOT EXISTS (SELECT 1 FROM price_history h WHERE h.medicine_id = p.medicine_id AND h.platform_id = p.platform_id);

CREATE TABLE IF NOT EXISTS ranking_snapshots (
  id BIGSERIAL PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  ranked JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
