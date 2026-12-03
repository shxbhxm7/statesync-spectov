import {
  LEGACY_SNAPSHOT_REVISION,
  MAX_SNAPSHOT_REVISION,
} from "@statesync/shared/snapshotRevision.js";

export async function allocateNextRevision(transaction, deviceId, dashboardId) {
  const key = [deviceId, dashboardId];

  const counters = transaction.table("revisionCounters");
  const snapshots = transaction.table("snapshots");

  const [counter, current] = await Promise.all([
    counters.get(key),
    snapshots.get(key),
  ]);

  const lastRevision = Math.max(
    counter?.lastRevision ?? LEGACY_SNAPSHOT_REVISION,
    current?.revision ?? LEGACY_SNAPSHOT_REVISION,
  );

  if (
    !Number.isSafeInteger(lastRevision) ||
    lastRevision < LEGACY_SNAPSHOT_REVISION ||
    lastRevision >= MAX_SNAPSHOT_REVISION
  ) {
    throw new Error("Cannot allocate the next snapshot revision");
  }

  const nextRevision = lastRevision + 1;

  await counters.put({
    deviceId,
    dashboardId,
    lastRevision: nextRevision,
  });

  return nextRevision;
}
