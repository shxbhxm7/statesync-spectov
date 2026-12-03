import { makeSnapshot } from "../test/snapshotFixture.js";

import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it } from "vitest";

import { db } from "./database.js";

import { saveLocalSnapshot, getLocalSnapshot } from "./snapshotStorage.js";

import { getSnapshotIdentity } from "./snapshotIdentity.js";

import {
  getReadySnapshots,
  getNextRetryAt,
  getQueueSummary,
  acknowledgeSnapshot,
  scheduleSnapshotRetry,
  markSnapshotFailed,
  markSnapshotConflict,
  retrySnapshotNow,
} from "./syncQueue.js";

import { SYNC_STATUS } from "./syncStatus.js";

async function createRecord(dashboardId = 1) {
  return saveLocalSnapshot(
    makeSnapshot({
      dashboardId,
      deviceId: "queue-test-device",
    }),
  );
}

function readRecord(dashboardId = 1) {
  return getLocalSnapshot("queue-test-device", dashboardId);
}

describe("Durable synchronization queue", () => {
  beforeEach(async () => {
    await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
      await db.snapshots.clear();
      await db.revisionCounters.clear();
    });
  });

  it("discovers pending snapshots", async () => {
    await createRecord(1);
    await createRecord(2);

    const ready = await getReadySnapshots();

    expect(ready).toHaveLength(2);
  });

  it("excludes synchronized snapshots", async () => {
    const record = await createRecord();

    await acknowledgeSnapshot(getSnapshotIdentity(record));

    expect(await getReadySnapshots()).toEqual([]);
  });

  it("respects the queue batch limit", async () => {
    await createRecord(1);
    await createRecord(2);
    await createRecord(3);

    expect(await getReadySnapshots({ limit: 2 })).toHaveLength(2);
  });

  it("rejects invalid batch limits", async () => {
    await expect(getReadySnapshots({ limit: 0 })).rejects.toThrow(RangeError);
  });

  it("persists retry metadata", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await scheduleSnapshotRetry(
      identity,
      new Error("Network unavailable"),
      5000,
      1000,
    );

    const current = await readRecord();

    expect(current.syncStatus).toBe(SYNC_STATUS.RETRY_WAIT);

    expect(current.attemptCount).toBe(1);
    expect(current.nextRetryAt).toBe(5000);

    expect(current.lastError.message).toBe("Network unavailable");

    expect(current.lastError.occurredAt).toBe(1000);

    expect(current.revision).toBe(record.revision);
    expect(current.updatedAt).toBe(record.updatedAt);
  });

  it("excludes retries that are not yet due", async () => {
    const record = await createRecord();

    await scheduleSnapshotRetry(
      getSnapshotIdentity(record),
      new Error("Timeout"),
      5000,
      1000,
    );

    expect(await getReadySnapshots({ now: 4999 })).toEqual([]);
  });

  it("includes retries when their time is reached", async () => {
    const record = await createRecord();

    await scheduleSnapshotRetry(
      getSnapshotIdentity(record),
      new Error("Timeout"),
      5000,
      1000,
    );

    expect(await getReadySnapshots({ now: 5000 })).toHaveLength(1);
  });

  it("returns the earliest scheduled retry", async () => {
    const first = await createRecord(1);
    const second = await createRecord(2);

    await scheduleSnapshotRetry(
      getSnapshotIdentity(first),
      new Error("Timeout"),
      9000,
      1000,
    );

    await scheduleSnapshotRetry(
      getSnapshotIdentity(second),
      new Error("Timeout"),
      5000,
      1000,
    );

    expect(await getNextRetryAt()).toBe(5000);
  });

  it("returns null when no retries exist", async () => {
    await createRecord();

    expect(await getNextRetryAt()).toBeNull();
  });

  it("increments attempts after repeated failures", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await scheduleSnapshotRetry(
      identity,
      new Error("First failure"),
      5000,
      1000,
    );

    await scheduleSnapshotRetry(
      identity,
      new Error("Second failure"),
      10000,
      5000,
    );

    const current = await readRecord();

    expect(current.attemptCount).toBe(2);
    expect(current.nextRetryAt).toBe(10000);
  });

  it("clears retry metadata after acknowledgement", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await scheduleSnapshotRetry(identity, new Error("Timeout"), 5000, 1000);

    await acknowledgeSnapshot(identity, 6000);

    const current = await readRecord();

    expect(current.syncStatus).toBe(SYNC_STATUS.SYNCED);

    expect(current.attemptCount).toBe(0);
    expect(current.nextRetryAt).toBe(0);
    expect(current.lastError).toBeNull();
    expect(current.syncedAt).toBe(6000);
  });

  it("excludes permanently failed snapshots", async () => {
    const record = await createRecord();

    await markSnapshotFailed(
      getSnapshotIdentity(record),
      new Error("Invalid request"),
    );

    expect(await getReadySnapshots()).toEqual([]);

    expect((await readRecord()).syncStatus).toBe(SYNC_STATUS.FAILED);
  });

  it("allows a failed snapshot to be retried manually", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await markSnapshotFailed(identity, new Error("Invalid request"));

    expect(await retrySnapshotNow(identity)).toBe(true);

    const current = await readRecord();

    expect(current.syncStatus).toBe(SYNC_STATUS.PENDING);

    expect(current.revision).toBe(record.revision);
    expect(current.attemptCount).toBe(0);
    expect(current.lastError).toBeNull();
  });

  it("excludes conflicts from automatic and manual retry", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await markSnapshotConflict(identity, new Error("Revision conflict"));

    expect(await getReadySnapshots()).toEqual([]);

    expect(await retrySnapshotNow(identity)).toBe(false);

    expect((await readRecord()).syncStatus).toBe(SYNC_STATUS.CONFLICT);
  });

  it("rejects acknowledgements for superseded snapshots", async () => {
    const oldRecord = await createRecord();
    const newRecord = await createRecord();

    expect(await acknowledgeSnapshot(getSnapshotIdentity(oldRecord))).toBe(
      false,
    );

    const current = await readRecord();

    expect(current.revision).toBe(newRecord.revision);

    expect(current.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("rejects failures for superseded snapshots", async () => {
    const oldRecord = await createRecord();
    const newRecord = await createRecord();

    expect(
      await scheduleSnapshotRetry(
        getSnapshotIdentity(oldRecord),
        new Error("Old request failed"),
        5000,
        1000,
      ),
    ).toBe(false);

    const current = await readRecord();

    expect(current.revision).toBe(newRecord.revision);
    expect(current.attemptCount).toBe(0);
    expect(current.lastError).toBeNull();
  });

  it("does not overwrite successful acknowledgements with failures", async () => {
    const record = await createRecord();
    const identity = getSnapshotIdentity(record);

    await acknowledgeSnapshot(identity);

    expect(
      await markSnapshotFailed(identity, new Error("Delayed failure")),
    ).toBe(false);

    expect((await readRecord()).syncStatus).toBe(SYNC_STATUS.SYNCED);
  });

  it("rejects retry timestamps in the past", async () => {
    const record = await createRecord();

    expect(() =>
      scheduleSnapshotRetry(
        getSnapshotIdentity(record),
        new Error("Timeout"),
        999,
        1000,
      ),
    ).toThrow(RangeError);
  });

  it("returns application-wide queue statistics", async () => {
    const first = await createRecord(1);
    const second = await createRecord(2);

    await createRecord(3);

    await acknowledgeSnapshot(getSnapshotIdentity(first));

    await markSnapshotFailed(
      getSnapshotIdentity(second),
      new Error("Invalid request"),
    );

    expect(await getQueueSummary()).toEqual({
      pending: 1,
      synced: 1,
      retry_wait: 0,
      failed: 1,
      conflict: 0,
      total: 3,
      outstanding: 2,
    });
  });
});
