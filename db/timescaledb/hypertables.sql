-- Optional: only does anything when the TimescaleDB extension is installed on the server.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb') THEN
    CREATE EXTENSION IF NOT EXISTS timescaledb;
    PERFORM create_hypertable('analytics_events', 'occurred_at', if_not_exists => TRUE, migrate_data => TRUE);
    PERFORM create_hypertable('price_history', 'recorded_at', if_not_exists => TRUE, migrate_data => TRUE);
  END IF;
END $$;
