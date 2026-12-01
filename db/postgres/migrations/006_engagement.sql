-- Phases 6-7: profile fields, watchlist, alerts, refills, analytics events, fetch status. Safe to re-run.

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_channels TEXT[] NOT NULL DEFAULT ARRAY['in_app'];

CREATE TABLE IF NOT EXISTS watchlists (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  target_price NUMERIC(10,2) NOT NULL CHECK (target_price > 0),
  last_alerted_price NUMERIC(10,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, medicine_id)
);

CREATE TABLE IF NOT EXISTS refill_reminders (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  interval_days INT NOT NULL DEFAULT 30 CHECK (interval_days BETWEEN 1 AND 365),
  next_reminder_on DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, medicine_id)
);

CREATE TABLE IF NOT EXISTS alert_events (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('price_drop', 'refill')),
  triggered_price NUMERIC(10,2),
  channel TEXT NOT NULL DEFAULT 'in_app',
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_alert_events_user ON alert_events (user_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_type TEXT NOT NULL CHECK (event_type IN ('search', 'compare_view', 'click_out', 'prescription_upload', 'symptom_search')),
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  org_id BIGINT REFERENCES organisations(id) ON DELETE SET NULL,
  medicine_id BIGINT REFERENCES medicines(id) ON DELETE SET NULL,
  platform_id BIGINT REFERENCES platforms(id) ON DELETE SET NULL,
  price NUMERIC(10,2),
  savings NUMERIC(10,2),
  PRIMARY KEY (id, occurred_at)
);
CREATE INDEX IF NOT EXISTS idx_analytics_org_time ON analytics_events (org_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_type_time ON analytics_events (event_type, occurred_at DESC);

CREATE TABLE IF NOT EXISTS platform_fetch_status (
  platform_id BIGINT PRIMARY KEY REFERENCES platforms(id) ON DELETE CASCADE,
  last_run_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_status TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS normalization_logs (
  id BIGSERIAL PRIMARY KEY,
  query TEXT NOT NULL,
  medicine_id BIGINT REFERENCES medicines(id) ON DELETE SET NULL,
  status TEXT NOT NULL,
  score INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
