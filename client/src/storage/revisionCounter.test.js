import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it } from "vitest";

import { MAX_SNAPSHOT_REVISION } from "@statesync/shared/snapshotRevision.js";

import { db } from "./database.js";

import { allocateNextRevision } from "./revisionCounter.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
  deleteLocalSnapshot,
} from "./snapshotStorage.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

const DEVICE_ID = "revision-test-device";
const DASHBOARD_ID = 1;

const KEY = [DEVICE_ID, DASHBOARD_ID];

function createSnapshot(overrides = {}) {
  return makeSnapshot({
    deviceId: DEVICE_ID,
    dashboardId: DASHBOARD_ID,
    ...overrides,
  });
}

function readSnapshot() {
  return getLocalSnapshot(DEVICE_ID, DASHBOARD_ID);
}

function readCounter() {
  return db.revisionCounters.get(KEY);
}

describe("Persistent snapshot revisions", () => {
  beforeEach(async () => {
    await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
      await db.snapshots.clear();
      await db.revisionCounters.clear();
    });
  });

  it("allocates revision 1 for a new session", async () => {
    const record = await saveLocalSnapshot(createSnapshot());

    expect(record.revision).toBe(1);

    expect((await readCounter()).lastRevision).toBe(1);
  });

  it("allocates monotonically increasing revisions", async () => {
    const revisions = [];

    for (let index = 0; index < 5; index++) {
      const record = await saveLocalSnapshot(createSnapshot());

      revisions.push(record.revision);
    }

    expect(revisions).toEqual([1, 2, 3, 4, 5]);

    expect((await readSnapshot()).revision).toBe(5);

    expect((await readCounter()).lastRevision).toBe(5);
  });

  it("maintains independent dashboard counters", async () => {
    await saveLocalSnapshot(createSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(createSnapshot({ dashboardId: 1 }));

    const other = await saveLocalSnapshot(createSnapshot({ dashboardId: 2 }));

    expect(other.revision).toBe(1);

    expect((await readCounter()).lastRevision).toBe(2);
  });

  it("maintains independent device counters", async () => {
    await saveLocalSnapshot(createSnapshot());

    await saveLocalSnapshot(createSnapshot());

    const other = await saveLocalSnapshot(
      createSnapshot({
        deviceId: "another-device",
      }),
    );

    expect(other.revision).toBe(1);

    expect((await readCounter()).lastRevision).toBe(2);
  });

  it("preserves counters after snapshot deletion", async () => {
    await saveLocalSnapshot(createSnapshot());

    await saveLocalSnapshot(createSnapshot());

    await deleteLocalSnapshot(DEVICE_ID, DASHBOARD_ID);

    expect(await readSnapshot()).toBeUndefined();

    expect((await readCounter()).lastRevision).toBe(2);

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(3);
  });

  it("recovers from a missing revision counter", async () => {
    await saveLocalSnapshot(createSnapshot());

    await saveLocalSnapshot(createSnapshot());

    await db.revisionCounters.delete(KEY);

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(3);

    expect((await readCounter()).lastRevision).toBe(3);
  });

  it("recovers from an outdated revision counter", async () => {
    await saveLocalSnapshot(createSnapshot());

    await saveLocalSnapshot(createSnapshot());

    await db.revisionCounters.update(KEY, {
      lastRevision: 0,
    });

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(3);
  });

  it("honors a counter ahead of the stored snapshot", async () => {
    await saveLocalSnapshot(createSnapshot());

    await db.revisionCounters.update(KEY, {
      lastRevision: 10,
    });

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(11);
  });

  it("allocates unique revisions during concurrent writes", async () => {
    const records = await Promise.all(
      Array.from({ length: 20 }, () => saveLocalSnapshot(createSnapshot())),
    );

    const revisions = records
      .map((record) => record.revision)
      .sort((a, b) => a - b);

    expect(revisions).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );

    expect((await readCounter()).lastRevision).toBe(20);

    expect((await readSnapshot()).revision).toBe(20);

    expect(await db.snapshots.count()).toBe(1);
  });

  it("does not consume revisions for invalid snapshots", async () => {
    const invalid = createSnapshot();

    invalid.state.workflow.step = 99;

    await expect(saveLocalSnapshot(invalid)).rejects.toThrow();

    expect(await readCounter()).toBeUndefined();

    expect(await readSnapshot()).toBeUndefined();

    const valid = await saveLocalSnapshot(createSnapshot());

    expect(valid.revision).toBe(1);
  });

  it("rolls back counter allocation when a transaction fails", async () => {
    await saveLocalSnapshot(createSnapshot());

    await expect(
      db.transaction(
        "rw",
        db.snapshots,
        db.revisionCounters,
        async (transaction) => {
          const revision = await allocateNextRevision(
            transaction,
            DEVICE_ID,
            DASHBOARD_ID,
          );

          expect(revision).toBe(2);

          throw new Error("Simulated failure");
        },
      ),
    ).rejects.toThrow("Simulated failure");

    expect((await readCounter()).lastRevision).toBe(1);

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(2);
  });

  it("rolls back both snapshot and counter changes", async () => {
    const original = await saveLocalSnapshot(createSnapshot());

    await expect(
      db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
        await saveLocalSnapshot(
          createSnapshot({
            title: "Uncommitted dashboard",
          }),
        );

        throw new Error("Abort transaction");
      }),
    ).rejects.toThrow("Abort transaction");

    expect(await readSnapshot()).toEqual(original);

    expect((await readCounter()).lastRevision).toBe(1);
  });

  it("preserves counters after closing and reopening the database", async () => {
    await saveLocalSnapshot(createSnapshot());

    await saveLocalSnapshot(createSnapshot());

    db.close();

    await db.open();

    const next = await saveLocalSnapshot(createSnapshot());

    expect(next.revision).toBe(3);
  });

  it("preserves pending snapshots after database reopening", async () => {
    const original = await saveLocalSnapshot(createSnapshot());

    db.close();

    await db.open();

    expect(await readSnapshot()).toEqual(original);
  });

  it("rejects revision overflow without modifying stored data", async () => {
    const original = await saveLocalSnapshot(createSnapshot());

    await db.revisionCounters.update(KEY, {
      lastRevision: MAX_SNAPSHOT_REVISION,
    });

    await expect(saveLocalSnapshot(createSnapshot())).rejects.toThrow(
      "Cannot allocate the next snapshot revision",
    );

    expect(await readSnapshot()).toEqual(original);

    expect((await readCounter()).lastRevision).toBe(MAX_SNAPSHOT_REVISION);
  });
});
