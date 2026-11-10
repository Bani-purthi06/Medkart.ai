-- Phase 3: uploaded prescriptions and the medicine lines parsed from them. Safe to re-run.
-- The image itself is never stored; only the extracted text and parsed lines.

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
