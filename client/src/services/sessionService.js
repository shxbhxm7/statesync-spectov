import { getDashboard } from "../api.js";

import { getDeviceId } from "../state/deviceId.js";

import { restoreSnapshot } from "../state/snapshot.js";

import {
  getLocalSnapshot,
  getLocalSnapshots,
} from "../storage/snapshotStorage.js";

import { snapshotSchema } from "@statesync/shared/snapshotSchema.js";

// Load a specific dashboard's working session
export async function loadEditorSession(dashboardId) {
  const local = await getLocalSnapshot(getDeviceId(), dashboardId);

  if (local) {
    return {
      type: "RESTORE_STATE",
      payload: restoreSnapshot(local.snapshot),
    };
  }

  const dashboard = await getDashboard(dashboardId);

  return {
    type: "LOAD_DASHBOARD",
    payload: dashboard,
  };
}

// Retrieve all sessions belonging to the current device
export function getDeviceSessions() {
  return getLocalSnapshots(getDeviceId());
}

// Retrieve the latest valid resumable session
export async function getLatestLocalSession() {
  const records = await getDeviceSessions();

  for (const record of records) {
    const result = snapshotSchema.safeParse(record.snapshot);

    if (result.success) {
      return {
        ...record,
        snapshot: result.data,
      };
    }
  }

  return null;
}
