CREATE TABLE dashboards (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    widgets JSONB NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE state_snapshots (
    id SERIAL PRIMARY KEY,
    device_id TEXT NOT NULL,
    dashboard_id INTEGER REFERENCES dashboards(id) ON DELETE CASCADE,
    state JSONB NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT state_snapshots_device_dashboard_key
        UNIQUE (device_id, dashboard_id),

    CONSTRAINT state_snapshots_revision_nonnegative
        CHECK (revision >= 0)
);

CREATE INDEX IF NOT EXISTS idx_snapshots_updated_at
ON state_snapshots (updated_at DESC);
BEGIN;
CREATE TABLE IF NOT EXISTS snapshot_history (
  id BIGSERIAL PRIMARY KEY,
  device_id TEXT NOT NULL,
  dashboard_id INTEGER NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  state JSONB NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 0),
  reason TEXT NOT NULL CHECK (reason IN ('synchronized', 'preserved')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS snapshot_history_dashboard_idx ON snapshot_history(dashboard_id, id DESC);
CREATE OR REPLACE FUNCTION record_snapshot_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dashboard_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO snapshot_history(device_id, dashboard_id, state, revision, reason)
  VALUES (NEW.device_id, NEW.dashboard_id, NEW.state, NEW.revision, 'synchronized');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS snapshot_history_trigger ON state_snapshots;
CREATE TRIGGER snapshot_history_trigger AFTER INSERT OR UPDATE ON state_snapshots
FOR EACH ROW EXECUTE FUNCTION record_snapshot_history();
INSERT INTO snapshot_history(device_id, dashboard_id, state, revision, reason, recorded_at)
SELECT s.device_id, s.dashboard_id, s.state, s.revision, 'synchronized', s.updated_at
FROM state_snapshots s WHERE s.dashboard_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM snapshot_history h WHERE h.device_id=s.device_id AND h.dashboard_id=s.dashboard_id AND h.revision=s.revision AND h.state=s.state
);
COMMIT;
