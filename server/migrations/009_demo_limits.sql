-- Serialize quota checks per workspace, including concurrent writes.
CREATE FUNCTION enforce_demo_limits() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE workspace_kind text;
BEGIN
  SELECT kind INTO workspace_kind FROM workspaces WHERE id=NEW.workspace_id FOR UPDATE;
  IF workspace_kind IS DISTINCT FROM 'demo' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME='dashboards' THEN
    IF TG_OP='INSERT' AND (SELECT count(*) FROM dashboards WHERE workspace_id=NEW.workspace_id)>=5 THEN
      RAISE EXCEPTION 'Demo dashboard limit reached' USING ERRCODE='P0001';
    END IF;
    IF jsonb_array_length(NEW.widgets)>20 THEN RAISE EXCEPTION 'Demo widget limit reached' USING ERRCODE='P0001'; END IF;
  ELSIF TG_TABLE_NAME='state_snapshots' THEN
    IF NOT EXISTS (SELECT 1 FROM state_snapshots WHERE workspace_id=NEW.workspace_id AND device_id=NEW.device_id) AND (SELECT count(DISTINCT device_id) FROM state_snapshots WHERE workspace_id=NEW.workspace_id)>=5 THEN
      RAISE EXCEPTION 'Demo device limit reached' USING ERRCODE='P0001';
    END IF;
  END IF;
  IF TG_TABLE_NAME IN ('state_snapshots','snapshot_history') THEN
    IF jsonb_typeof(NEW.state->'document'->'widgets')='array' AND jsonb_array_length(NEW.state->'document'->'widgets')>20 THEN
      RAISE EXCEPTION 'Demo widget limit reached' USING ERRCODE='P0001';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER demo_dashboard_limits BEFORE INSERT OR UPDATE ON dashboards FOR EACH ROW EXECUTE FUNCTION enforce_demo_limits();
CREATE TRIGGER demo_snapshot_limits BEFORE INSERT OR UPDATE ON state_snapshots FOR EACH ROW EXECUTE FUNCTION enforce_demo_limits();
CREATE TRIGGER demo_history_limits BEFORE INSERT ON snapshot_history FOR EACH ROW EXECUTE FUNCTION enforce_demo_limits();
CREATE FUNCTION trim_demo_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM workspaces WHERE id=NEW.workspace_id AND kind='demo') THEN
   DELETE FROM snapshot_history WHERE workspace_id=NEW.workspace_id AND dashboard_id=NEW.dashboard_id AND id IN (SELECT id FROM snapshot_history WHERE workspace_id=NEW.workspace_id AND dashboard_id=NEW.dashboard_id ORDER BY id DESC OFFSET 100);
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER demo_history_retention AFTER INSERT ON snapshot_history FOR EACH ROW EXECUTE FUNCTION trim_demo_history();
