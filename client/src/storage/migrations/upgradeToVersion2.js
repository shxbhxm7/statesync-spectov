import { LEGACY_SNAPSHOT_REVISION } from "@statesync/shared/snapshotRevision.js";

import { SYNC_STATUS, createRetryMetadata } from "../syncStatus.js";

export async function upgradeToVersion2(transaction) {
  const snapshots = transaction.table("snapshots");
  const counters = transaction.table("revisionCounters");

  await snapshots.toCollection().modify((record) => {
    const isSynced = record.syncStatus === SYNC_STATUS.SYNCED;

    record.revision = isSynced ? LEGACY_SNAPSHOT_REVISION : 1;

    record.syncStatus = isSynced ? SYNC_STATUS.SYNCED : SYNC_STATUS.PENDING;

    Object.assign(record, createRetryMetadata());
  });

  const records = await snapshots.toArray();

  await counters.bulkPut(
    records.map((record) => ({
      deviceId: record.deviceId,
      dashboardId: record.dashboardId,
      lastRevision: record.revision,
    })),
  );
}
