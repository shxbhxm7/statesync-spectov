import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearSnapshotDatabase } from "../../test/clearSnapshotDatabase.js";

import { makeSnapshot } from "../../test/snapshotFixture.js";

import { db } from "../../storage/database.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
  deleteLocalSnapshot,
  SYNC_STATUS,
} from "../../storage/snapshotStorage.js";

import { acknowledgeSnapshot } from "../../storage/syncQueue.js";

import { getSnapshotIdentity } from "../../storage/snapshotIdentity.js";

function saveRevision(overrides = {}) {
  return saveLocalSnapshot(makeSnapshot(overrides));
}

function readCurrent(record) {
  return getLocalSnapshot(record.deviceId, record.dashboardId);
}

function acknowledge(record) {
  return acknowledgeSnapshot(getSnapshotIdentity(record));
}

beforeEach(async () => {
  await clearSnapshotDatabase();
});

afterEach(async () => {
  await clearSnapshotDatabase();
});

describe("Concurrent revision allocation", () => {
  it("allocates unique revisions for simultaneous writes", async () => {
    const records = await Promise.all(
      Array.from({ length: 10 }, () => saveRevision()),
    );

    const revisions = records
      .map((record) => record.revision)
      .sort((a, b) => a - b);

    expect(revisions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect(new Set(revisions).size).toBe(10);
  });

  it("retains the snapshot with the highest allocated revision", async () => {
    const records = await Promise.all(
      Array.from({ length: 10 }, () => saveRevision()),
    );

    const latest = records.reduce((highest, record) =>
      record.revision > highest.revision ? record : highest,
    );

    const stored = await readCurrent(latest);

    expect(stored.revision).toBe(10);

    expect(stored.snapshot.snapshotId).toBe(latest.snapshot.snapshotId);

    expect(stored.snapshot).toEqual(latest.snapshot);

    expect(await db.snapshots.count()).toBe(1);
  });

  it("maintains independent revision counters for different dashboards", async () => {
    const records = await Promise.all([
      saveRevision({ dashboardId: 1 }),
      saveRevision({ dashboardId: 2 }),
      saveRevision({ dashboardId: 1 }),
      saveRevision({ dashboardId: 2 }),
    ]);

    for (const dashboardId of [1, 2]) {
      const revisions = records
        .filter((record) => record.dashboardId === dashboardId)
        .map((record) => record.revision)
        .sort((a, b) => a - b);

      expect(revisions).toEqual([1, 2]);
    }

    expect(await db.snapshots.count()).toBe(2);
  });

  it("maintains independent revision counters for different devices", async () => {
    const records = await Promise.all([
      saveRevision({ deviceId: "device-a" }),
      saveRevision({ deviceId: "device-b" }),
      saveRevision({ deviceId: "device-a" }),
      saveRevision({ deviceId: "device-b" }),
    ]);

    for (const deviceId of ["device-a", "device-b"]) {
      const revisions = records
        .filter((record) => record.deviceId === deviceId)
        .map((record) => record.revision)
        .sort((a, b) => a - b);

      expect(revisions).toEqual([1, 2]);
    }

    expect(await db.snapshots.count()).toBe(2);
  });
});

describe("Stale acknowledgement protection", () => {
  it("rejects an acknowledgement for an older revision", async () => {
    const first = await saveRevision();
    const second = await saveRevision();

    const acknowledged = await acknowledge(first);

    expect(acknowledged).toBe(false);

    const stored = await readCurrent(second);

    expect(stored).toEqual(second);

    expect(stored.revision).toBe(2);

    expect(stored.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("rejects an incorrect snapshot ID even when the revision matches", async () => {
    const record = await saveRevision();

    const acknowledged = await acknowledgeSnapshot({
      ...getSnapshotIdentity(record),

      snapshotId: crypto.randomUUID(),
    });

    expect(acknowledged).toBe(false);

    expect(await readCurrent(record)).toEqual(record);
  });

  it("acknowledges the current revision successfully", async () => {
    const record = await saveRevision();

    expect(await acknowledge(record)).toBe(true);

    const stored = await readCurrent(record);

    expect(stored.syncStatus).toBe(SYNC_STATUS.SYNCED);

    expect(stored.revision).toBe(record.revision);

    expect(stored.snapshot).toEqual(record.snapshot);

    expect(stored.syncedAt).toEqual(expect.any(Number));
  });

  it("does not mutate an already acknowledged revision", async () => {
    const record = await saveRevision();

    expect(await acknowledge(record)).toBe(true);

    const beforeDuplicate = await readCurrent(record);

    expect(await acknowledge(record)).toBe(false);

    const afterDuplicate = await readCurrent(record);

    expect(afterDuplicate).toEqual(beforeDuplicate);
  });

  it("rejects stale acknowledgements after the latest revision is synchronized", async () => {
    const first = await saveRevision();
    const second = await saveRevision();

    await acknowledge(second);

    const beforeStale = await readCurrent(second);

    expect(await acknowledge(first)).toBe(false);

    expect(await readCurrent(second)).toEqual(beforeStale);
  });

  it("accepts only one of several concurrent acknowledgements", async () => {
    const record = await saveRevision();

    const results = await Promise.all(
      Array.from({ length: 10 }, () => acknowledge(record)),
    );

    expect(results.filter(Boolean)).toHaveLength(1);

    const stored = await readCurrent(record);

    expect(stored.syncStatus).toBe(SYNC_STATUS.SYNCED);
  });

  it("accepts only the latest revision when acknowledgements arrive out of order", async () => {
    const first = await saveRevision();
    const second = await saveRevision();
    const third = await saveRevision();

    const results = await Promise.all([
      acknowledge(second),
      acknowledge(third),
      acknowledge(first),
    ]);

    expect(results).toEqual([false, true, false]);

    const stored = await readCurrent(third);

    expect(stored.revision).toBe(3);

    expect(stored.syncStatus).toBe(SYNC_STATUS.SYNCED);

    expect(stored.snapshot).toEqual(third.snapshot);
  });
});

describe("Concurrent capture and acknowledgement", () => {
  it("preserves a newer capture when an older acknowledgement runs concurrently", async () => {
    const first = await saveRevision();

    const [second] = await Promise.all([saveRevision(), acknowledge(first)]);

    const stored = await readCurrent(second);

    expect(stored.revision).toBe(2);

    expect(stored.snapshot).toEqual(second.snapshot);

    expect(stored.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("preserves a newer capture when acknowledgement is submitted first", async () => {
    const first = await saveRevision();

    const [, second] = await Promise.all([acknowledge(first), saveRevision()]);

    const stored = await readCurrent(second);

    expect(stored.revision).toBe(2);

    expect(stored.snapshot).toEqual(second.snapshot);

    expect(stored.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("preserves the latest revision during multiple concurrent captures and acknowledgements", async () => {
    const first = await saveRevision();

    const results = await Promise.all([
      saveRevision(),
      acknowledge(first),
      saveRevision(),
      acknowledge(first),
      saveRevision(),
    ]);

    const latest = results[4];

    const stored = await readCurrent(latest);

    expect(stored.revision).toBe(4);

    expect(stored.snapshot).toEqual(latest.snapshot);

    expect(stored.syncStatus).toBe(SYNC_STATUS.PENDING);
  });
});

describe("Snapshot deletion and recreation", () => {
  it("rejects acknowledgement after a snapshot is deleted", async () => {
    const record = await saveRevision();

    await deleteLocalSnapshot(record.deviceId, record.dashboardId);

    expect(await acknowledge(record)).toBe(false);

    expect(await db.snapshots.count()).toBe(0);
  });

  it("does not reuse revision numbers after deletion", async () => {
    const first = await saveRevision();
    const second = await saveRevision();

    await deleteLocalSnapshot(second.deviceId, second.dashboardId);

    const recreated = await saveRevision();

    expect(first.revision).toBe(1);

    expect(second.revision).toBe(2);

    expect(recreated.revision).toBe(3);
  });

  it("rejects an acknowledgement from before snapshot recreation", async () => {
    const first = await saveRevision();

    await deleteLocalSnapshot(first.deviceId, first.dashboardId);

    const recreated = await saveRevision();

    expect(await acknowledge(first)).toBe(false);

    expect(await readCurrent(recreated)).toEqual(recreated);

    expect(recreated.revision).toBe(2);
  });

  it("successfully acknowledges a recreated snapshot", async () => {
    const first = await saveRevision();

    await deleteLocalSnapshot(first.deviceId, first.dashboardId);

    const recreated = await saveRevision();

    expect(await acknowledge(recreated)).toBe(true);

    const stored = await readCurrent(recreated);

    expect(stored.revision).toBe(2);

    expect(stored.syncStatus).toBe(SYNC_STATUS.SYNCED);
  });
});

describe("Session isolation", () => {
  it("does not acknowledge another dashboard belonging to the same device", async () => {
    const first = await saveRevision({
      dashboardId: 1,
    });

    const second = await saveRevision({
      dashboardId: 2,
    });

    await acknowledge(first);

    expect((await readCurrent(first)).syncStatus).toBe(SYNC_STATUS.SYNCED);

    expect(await readCurrent(second)).toEqual(second);
  });

  it("does not acknowledge another device working on the same dashboard", async () => {
    const first = await saveRevision({
      deviceId: "device-a",
    });

    const second = await saveRevision({
      deviceId: "device-b",
    });

    await acknowledge(first);

    expect((await readCurrent(first)).syncStatus).toBe(SYNC_STATUS.SYNCED);

    expect(await readCurrent(second)).toEqual(second);
  });
});
