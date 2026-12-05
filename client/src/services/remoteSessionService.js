import { snapshotSchema } from "@statesync/shared/snapshotSchema.js";
import { getStateSessions } from "../api.js";
import { getDeviceId, getDeviceName } from "../state/deviceId.js";
import { createId } from "../utils/createId.js";
import { saveLocalSnapshot } from "../storage/snapshotStorage.js";

export function parseRemoteSession(row) {
  if (!row || !row.state) return null;
  const { schemaVersion, snapshotId, ...state } = row.state;
  const result = snapshotSchema.safeParse({
    schemaVersion, snapshotId, state,
    deviceId: row.device_id,
    dashboardId: row.dashboard_id,
  });
  if (!result.success) return null;
  return {
    snapshot: result.data,
    revision: row.revision,
    updatedAt: row.updated_at,
    dashboardVersion: row.dashboard_version,
  };
}

export async function listRemoteSessions({ signal, deviceId = getDeviceId() } = {}) {
  const rows = await getStateSessions({ signal });
  if (!Array.isArray(rows)) throw new Error("Invalid remote session response");
  return rows.map(parseRemoteSession).filter(
    session => session && session.snapshot.deviceId !== deviceId,
  );
}

export async function restoreRemoteSession(session, {
  deviceId = getDeviceId(), deviceName = getDeviceName(),
} = {}) {
  const source = snapshotSchema.parse(session.snapshot);
  if (source.deviceId === deviceId) throw new Error("This session belongs to the current device");
  const snapshot = snapshotSchema.parse({
    ...source,
    deviceId,
    snapshotId: createId(),
    state: {
      ...source.state,
      deviceName,
      capturedAt: new Date().toISOString(),
    },
  });
  return saveLocalSnapshot(snapshot, { requireAbsent: true });
}
