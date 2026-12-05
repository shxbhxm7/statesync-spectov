BEGIN;
ALTER TABLE state_snapshots DROP CONSTRAINT state_snapshots_dashboard_id_fkey;
ALTER TABLE state_snapshots ADD CONSTRAINT state_snapshots_dashboard_id_fkey
  FOREIGN KEY (dashboard_id) REFERENCES dashboards(id) ON DELETE CASCADE;
COMMIT;
