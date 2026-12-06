-- Run inside a transaction. Foundation only: does not authorize public access.
CREATE TABLE workspaces (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('private', 'demo')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  CHECK ((kind = 'private' AND expires_at IS NULL) OR
         (kind = 'demo' AND expires_at IS NOT NULL AND expires_at > created_at))
);
INSERT INTO workspaces(id, kind) VALUES ('00000000-0000-4000-8000-000000000001', 'private');
ALTER TABLE dashboards ADD COLUMN workspace_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE dashboards ADD CONSTRAINT dashboards_workspace_id_key UNIQUE (workspace_id, id);
ALTER TABLE state_snapshots ADD COLUMN workspace_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE snapshot_history ADD COLUMN workspace_id uuid NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE state_snapshots ADD CONSTRAINT snapshots_workspace_dashboard_fk FOREIGN KEY (workspace_id, dashboard_id) REFERENCES dashboards(workspace_id, id) ON DELETE CASCADE;
ALTER TABLE snapshot_history ADD CONSTRAINT history_workspace_dashboard_fk FOREIGN KEY (workspace_id, dashboard_id) REFERENCES dashboards(workspace_id, id) ON DELETE CASCADE;
CREATE INDEX dashboards_workspace_updated_idx ON dashboards(workspace_id, updated_at DESC);
CREATE INDEX snapshots_workspace_updated_idx ON state_snapshots(workspace_id, updated_at DESC);
CREATE INDEX history_workspace_cursor_idx ON snapshot_history(workspace_id, id DESC);
CREATE OR REPLACE FUNCTION record_snapshot_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dashboard_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO snapshot_history(workspace_id, device_id, dashboard_id, state, revision, reason)
  VALUES (NEW.workspace_id, NEW.device_id, NEW.dashboard_id, NEW.state, NEW.revision, 'synchronized');
  RETURN NEW;
END;
$$;
