import { db } from "./database.js";

import { snapshotSchema } from "@statesync/shared/snapshotSchema.js";

export const SYNC_STATUS = Object.freeze({
  PENDING: "pending",
  SYNCED: "synced",
});

function getKey({ deviceId, dashboardId }) {
  return [deviceId, dashboardId];
}

export async function saveLocalSnapshot(snapshot) {
  const validated = snapshotSchema.parse(snapshot);

  const record = {
    deviceId: validated.deviceId,
    dashboardId: validated.dashboardId,
    snapshot: validated,
    syncStatus: SYNC_STATUS.PENDING,
    updatedAt: Date.now(),
    syncedAt: null,
  };

  await db.snapshots.put(record);

  return record;
}

export function getLocalSnapshot(deviceId, dashboardId) {
  return db.snapshots.get([deviceId, dashboardId]);
}

export async function getLocalSnapshots(deviceId) {
  const records = await db.snapshots
    .where("deviceId")
    .equals(deviceId)
    .toArray();

  return records.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getPendingSnapshots() {
  return db.snapshots.where("syncStatus").equals(SYNC_STATUS.PENDING).toArray();
}

export async function markSnapshotSynced(snapshot) {
  const key = getKey(snapshot);

  return db.transaction("rw", db.snapshots, async () => {
    const current = await db.snapshots.get(key);

    if (!current || current.snapshot.snapshotId !== snapshot.snapshotId) {
      return false;
    }

    await db.snapshots.update(key, {
      syncStatus: SYNC_STATUS.SYNCED,
      syncedAt: Date.now(),
    });

    return true;
  });
}

export function deleteLocalSnapshot(deviceId, dashboardId) {
  return db.snapshots.delete([deviceId, dashboardId]);
}
