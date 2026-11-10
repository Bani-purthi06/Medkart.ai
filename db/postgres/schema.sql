CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS salts (
  id BIGSERIAL PRIMARY KEY,
  salt_name TEXT NOT NULL UNIQUE,
  salt_strength TEXT,
  therapeutic_class TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS medicines (
  id BIGSERIAL PRIMARY KEY,
  medicine_name TEXT NOT NULL UNIQUE,
  brand_name TEXT NOT NULL,
  salt_id BIGINT REFERENCES salts(id) ON DELETE SET NULL,
  dosage_form TEXT,
  strength TEXT,
  manufacturer TEXT,
  is_rx_only BOOLEAN NOT NULL DEFAULT TRUE,
  use_case TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS substitutes (
  id BIGSERIAL PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  substitute_medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  rationale TEXT,
  trust_score NUMERIC(4,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (medicine_id, substitute_medicine_id)
);

CREATE TABLE IF NOT EXISTS platforms (
  id BIGSERIAL PRIMARY KEY,
  platform_name TEXT NOT NULL UNIQUE,
  platform_slug TEXT NOT NULL UNIQUE,
  base_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  fetch_mode TEXT NOT NULL DEFAULT 'static' CHECK (fetch_mode IN ('static', 'browser')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prices (
  id BIGSERIAL PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  platform_id BIGINT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
  mrp NUMERIC(10,2) NOT NULL,
  selling_price NUMERIC(10,2) NOT NULL,
  pack_size TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_url TEXT,
  delivery_eta TEXT,
  UNIQUE (medicine_id, platform_id, pack_size)
);

CREATE TABLE IF NOT EXISTS organisations (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  org_type TEXT NOT NULL DEFAULT 'other' CHECK (org_type IN ('insurer', 'hospital', 'other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'org_admin', 'platform_admin')),
  org_id BIGINT REFERENCES organisations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS prescriptions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'uploaded'
    CHECK (status IN ('uploaded', 'ocr_processing', 'structuring', 'normalized', 'failed')),
  ocr_provider TEXT,
  ocr_confidence NUMERIC(5,2),
  raw_text TEXT,
  cleaned_text TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_prescriptions_user ON prescriptions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS prescription_items (
  id BIGSERIAL PRIMARY KEY,
  prescription_id BIGINT NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  line_no INT NOT NULL,
  raw_line TEXT NOT NULL,
  drug_name TEXT NOT NULL,
  form TEXT,
  strength TEXT,
  dose_morning NUMERIC(4,2),
  dose_afternoon NUMERIC(4,2),
  dose_night NUMERIC(4,2),
  times_per_day NUMERIC(4,2),
  as_needed BOOLEAN NOT NULL DEFAULT FALSE,
  frequency_text TEXT,
  duration_days INT,
  instructions TEXT,
  parse_confidence NUMERIC(3,2) NOT NULL,
  medicine_id BIGINT REFERENCES medicines(id) ON DELETE SET NULL,
  match_status TEXT NOT NULL CHECK (match_status IN ('matched', 'low_confidence', 'no_match')),
  match_score INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription ON prescription_items (prescription_id, line_no);
