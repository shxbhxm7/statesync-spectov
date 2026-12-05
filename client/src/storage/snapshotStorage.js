import { acknowledgeSnapshot } from "./syncQueue.js";

import { getSnapshotIdentity, matchesSnapshotIdentity } from "./snapshotIdentity.js";

import { db } from "./database.js";

import { snapshotSchema } from "@statesync/shared/snapshotSchema.js";

import { SYNC_STATUS, createRetryMetadata } from "./syncStatus.js";

import { allocateNextRevision } from "./revisionCounter.js";

export { SYNC_STATUS };

export async function saveLocalSnapshot(snapshot, { requireAbsent = false, expectedIdentity, revisionFloor = 0 } = {}) {
  const validated = snapshotSchema.parse(snapshot);

  const { deviceId, dashboardId } = validated;

  return db.transaction(
    "rw",
    db.snapshots,
    db.revisionCounters,
    async (transaction) => {
      if (requireAbsent && await db.snapshots.get([deviceId, dashboardId])) {
        throw new Error("Local working state already exists. Resume it or review versions in Devices or Timeline.");
      }

      if (expectedIdentity) {
        const current = await db.snapshots.get([deviceId, dashboardId]);
        if (!matchesSnapshotIdentity(current, expectedIdentity)) throw new Error("Local session changed. Review it again.");
      }
      if (revisionFloor > 0) {
        const counter = await db.revisionCounters.get([deviceId, dashboardId]);
        if (revisionFloor > (counter?.lastRevision ?? 0)) {
          await db.revisionCounters.put({ deviceId, dashboardId, lastRevision: revisionFloor });
        }
      }
      const revision = await allocateNextRevision(
        transaction,
        deviceId,
        dashboardId,
      );

      const record = {
        deviceId,
        dashboardId,
        snapshot: validated,
        revision,
        syncStatus: SYNC_STATUS.PENDING,
        updatedAt: Date.now(),
        syncedAt: null,
        ...createRetryMetadata(),
      };

      await db.snapshots.put(record);

      return record;
    },
  );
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

export async function markSnapshotSynced(snapshot, revision) {
  const current = await getLocalSnapshot(
    snapshot.deviceId,
    snapshot.dashboardId,
  );

  if (
    !current ||
    current.snapshot.snapshotId !== snapshot.snapshotId ||
    (revision !== undefined && current.revision !== revision)
  ) {
    return false;
  }

  return acknowledgeSnapshot(getSnapshotIdentity(current));
}

export function deleteDashboardSnapshots(dashboardId) {
  return db.snapshots.where("dashboardId").equals(dashboardId).delete();
}

export function deleteLocalSnapshot(deviceId, dashboardId) {
  // Preserve the revision counter to prevent revision reuse.
  return db.snapshots.delete([deviceId, dashboardId]);
}
