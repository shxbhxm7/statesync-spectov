export const SNAPSHOT_WRITE_RESULT = Object.freeze({
  NOT_FOUND: "not_found",
  SAVED: "saved",
  DUPLICATE: "duplicate",
  CONFLICT: "conflict",
});

export async function writeSnapshot(
  pool,
  { deviceId, dashboardId, state, revision, workspaceId },
) {
  const serializedState = JSON.stringify(state);

  const { rows } = await pool.query(
    `
      INSERT INTO state_snapshots (
        device_id,
        dashboard_id,
        state,
        revision, workspace_id
      )
      SELECT $1, id, $3::jsonb, $4, workspace_id FROM dashboards WHERE id=$2 AND workspace_id=$5

      ON CONFLICT (device_id, dashboard_id)
      DO UPDATE SET
        state = EXCLUDED.state,
        revision = EXCLUDED.revision,
        updated_at = NOW()

      WHERE
        state_snapshots.workspace_id = EXCLUDED.workspace_id AND (EXCLUDED.revision > state_snapshots.revision
        OR (
          EXCLUDED.revision = 0
          AND state_snapshots.revision = 0
        ))

      RETURNING *
    `,
    [deviceId, dashboardId, serializedState, revision, workspaceId],
  );

  if (rows.length > 0) {
    return {
      outcome: SNAPSHOT_WRITE_RESULT.SAVED,
      snapshot: rows[0],
    };
  }

  const existing = await pool.query(
    `
      SELECT
        *,
        state = $3::jsonb AS same_payload
      FROM state_snapshots
      WHERE device_id = $1
        AND dashboard_id = $2 AND workspace_id=$4
    `,
    [deviceId, dashboardId, serializedState, workspaceId],
  );

  const current = existing.rows[0];

  if (!current) {
    return {
      outcome: SNAPSHOT_WRITE_RESULT.NOT_FOUND,
      snapshot: null,
    };
  }

  const { same_payload, ...snapshot } = current;

  const isDuplicate =
    revision > 0 &&
    snapshot.revision === revision &&
    snapshot.state.snapshotId === state.snapshotId &&
    same_payload;

  return {
    outcome: isDuplicate
      ? SNAPSHOT_WRITE_RESULT.DUPLICATE
      : SNAPSHOT_WRITE_RESULT.CONFLICT,
    snapshot,
  };
}
