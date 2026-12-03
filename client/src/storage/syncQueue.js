import { serializeSyncError } from "../sync/serializeSyncError.js";

import Dexie from "dexie";

import { db } from "./database.js";

import { SYNC_STATUS, createRetryMetadata } from "./syncStatus.js";

import { updateSnapshotRecord } from "./updateSnapshotRecord.js";

const DEFAULT_BATCH_SIZE = 50;

const ELIGIBLE_STATUSES = [SYNC_STATUS.PENDING, SYNC_STATUS.RETRY_WAIT];

export async function getReadySnapshots({
  now = Date.now(),
  limit = DEFAULT_BATCH_SIZE,
} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("Queue limit must be a positive integer");
  }

  if (!Number.isFinite(now) || now < 0) {
    throw new RangeError("Invalid queue timestamp");
  }

  const groups = await Promise.all(
    ELIGIBLE_STATUSES.map((status) =>
      db.snapshots
        .where("[syncStatus+nextRetryAt]")
        .between([status, Dexie.minKey], [status, now], true, true)
        .limit(limit)
        .toArray(),
    ),
  );

  return groups
    .flat()
    .sort((a, b) => a.nextRetryAt - b.nextRetryAt || a.updatedAt - b.updatedAt)
    .slice(0, limit);
}

export async function getNextRetryAt() {
  const record = await db.snapshots
    .where("[syncStatus+nextRetryAt]")
    .between(
      [SYNC_STATUS.RETRY_WAIT, Dexie.minKey],
      [SYNC_STATUS.RETRY_WAIT, Dexie.maxKey],
      true,
      true,
    )
    .first();

  return record?.nextRetryAt ?? null;
}

export async function getQueueSummary() {
  const statuses = Object.values(SYNC_STATUS);

  return db.transaction("r", db.snapshots, async () => {
    const counts = await Promise.all(
      statuses.map((status) =>
        db.snapshots.where("syncStatus").equals(status).count(),
      ),
    );

    const summary = Object.fromEntries(
      statuses.map((status, index) => [status, counts[index]]),
    );

    return {
      ...summary,
      total: counts.reduce((sum, count) => sum + count, 0),
      outstanding:
        summary[SYNC_STATUS.PENDING] +
        summary[SYNC_STATUS.RETRY_WAIT] +
        summary[SYNC_STATUS.FAILED] +
        summary[SYNC_STATUS.CONFLICT],
    };
  });
}

export function acknowledgeSnapshot(identity, now = Date.now()) {
  return updateSnapshotRecord(identity, (current) => {
    if (current.syncStatus === SYNC_STATUS.CONFLICT) {
      return null;
    }

    if (current.syncStatus === SYNC_STATUS.SYNCED) {
      return null;
    }

    return {
      syncStatus: SYNC_STATUS.SYNCED,
      syncedAt: now,
      ...createRetryMetadata(),
    };
  });
}

function canRecordFailure(record) {
  return ELIGIBLE_STATUSES.includes(
    record.syncStatus,
  );
}

function recordFailure(
  identity,
  {
    status,
    error,
    nextRetryAt = 0,
    now = Date.now(),
  },
) {
  const lastError = serializeSyncError(error, now);

  return updateSnapshotRecord(
    identity,
    current => {
      if (!canRecordFailure(current)) {
        return null;
      }

      return {
        syncStatus: status,
        attemptCount:
          (current.attemptCount ?? 0) + 1,
        nextRetryAt,
        lastError,
        syncedAt: null,
      };
    },
  );
}

export function scheduleSnapshotRetry(
  identity,
  error,
  nextRetryAt,
  now = Date.now(),
) {
  if (
    !Number.isFinite(nextRetryAt) ||
    nextRetryAt < now
  ) {
    throw new RangeError(
      "Retry time cannot be in the past",
    );
  }

  return recordFailure(identity, {
    status: SYNC_STATUS.RETRY_WAIT,
    error,
    nextRetryAt,
    now,
  });
}

export function markSnapshotFailed(
  identity,
  error,
  now = Date.now(),
) {
  return recordFailure(identity, {
    status: SYNC_STATUS.FAILED,
    error,
    now,
  });
}

export function markSnapshotConflict(
  identity,
  error,
  now = Date.now(),
) {
  return recordFailure(identity, {
    status: SYNC_STATUS.CONFLICT,
    error,
    now,
  });
}

export function retrySnapshotNow(identity) {
  return updateSnapshotRecord(
    identity,
    current => {
      const retryableStatuses = [
        SYNC_STATUS.PENDING,
        SYNC_STATUS.RETRY_WAIT,
        SYNC_STATUS.FAILED,
      ];

      if (
        !retryableStatuses.includes(
          current.syncStatus,
        )
      ) {
        return null;
      }

      return {
        syncStatus: SYNC_STATUS.PENDING,
        ...createRetryMetadata(),
      };
    },
  );
}