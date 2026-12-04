import { db } from "./database.js";

import { getSnapshotIdentity } from "./snapshotIdentity.js";

import { SYNC_STATUS } from "./syncStatus.js";

const STATUS_PRIORITY = Object.freeze({
  [SYNC_STATUS.CONFLICT]: 0,
  [SYNC_STATUS.FAILED]: 1,
  [SYNC_STATUS.RETRY_WAIT]: 2,
  [SYNC_STATUS.PENDING]: 3,
  [SYNC_STATUS.SYNCED]: 4,
});

export function toSyncSession(record) {
  return {
    ...getSnapshotIdentity(record),

    title: record.snapshot.state.document.title,
    deviceName: record.snapshot.state.deviceName,

    syncStatus: record.syncStatus,
    updatedAt: record.updatedAt,
    syncedAt: record.syncedAt,

    attemptCount: record.attemptCount ?? 0,
    nextRetryAt: record.nextRetryAt ?? 0,
    lastError: record.lastError ?? null,
  };
}

export function sortSyncSessions(sessions) {
  return [...sessions].sort((a, b) => {
    const priorityA = STATUS_PRIORITY[a.syncStatus] ?? 99;

    const priorityB = STATUS_PRIORITY[b.syncStatus] ?? 99;

    return priorityA - priorityB || b.updatedAt - a.updatedAt;
  });
}

export async function getSyncSessions() {
  const records = await db.snapshots.toArray();

  return sortSyncSessions(records.map(toSyncSession));
}
