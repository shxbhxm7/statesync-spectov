BEGIN;

ALTER TABLE state_snapshots
DROP CONSTRAINT IF EXISTS state_snapshots_device_id_key;

ALTER TABLE state_snapshots
ADD CONSTRAINT state_snapshots_device_dashboard_key
UNIQUE (device_id, dashboard_id);

CREATE INDEX IF NOT EXISTS idx_snapshots_updated_at
ON state_snapshots (updated_at DESC);

COMMIT;