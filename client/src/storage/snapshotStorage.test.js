import "fake-indexeddb/auto";

import { describe, it, expect, beforeEach, afterAll } from "vitest";

import { db } from "./database.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
  getLocalSnapshots,
  getPendingSnapshots,
  markSnapshotSynced,
  deleteLocalSnapshot,
  SYNC_STATUS,
} from "./snapshotStorage.js";

import { initialState } from "../state/StateEngine.js";

import { createSnapshot, restoreSnapshot } from "../state/snapshot.js";

function makeSnapshot(overrides = {}) {
  return createSnapshot(
    {
      ...initialState,
      dashboardId: 1,
      title: "Sales Dashboard",
      step: 2,
      widgets: [
        {
          id: "w1",
          type: "bar",
          title: "Revenue",
        },
      ],
      selectedWidgetId: "w1",
      scrollPosition: 350,
      unsavedChanges: 2,
      ...overrides,
    },
    {
      deviceId: "test-device",
      deviceName: "Test Laptop",
    },
  );
}

beforeEach(async () => {
  await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
    await db.snapshots.clear();
    await db.revisionCounters.clear();
  });
});

afterAll(async () => {
  await db.delete();
});

describe("IndexedDB snapshot storage", () => {
  it("returns the most recently captured session first", async () => {
    const first = makeSnapshot({ dashboardId: 2 });
    const second = makeSnapshot({ dashboardId: 5 });
    const third = makeSnapshot({ dashboardId: 6 });

    await saveLocalSnapshot(first);
    await saveLocalSnapshot(second);
    await saveLocalSnapshot(third);

    await db.snapshots.update(["test-device", 2], { updatedAt: 1000 });

    await db.snapshots.update(["test-device", 5], { updatedAt: 2000 });

    await db.snapshots.update(["test-device", 6], { updatedAt: 3000 });

    const sessions = await getLocalSnapshots("test-device");

    expect(sessions.map((session) => session.dashboardId)).toEqual([6, 5, 2]);
  });

  it("persists a snapshot locally", async () => {
    const snapshot = makeSnapshot();

    await saveLocalSnapshot(snapshot);

    const saved = await getLocalSnapshot(
      snapshot.deviceId,
      snapshot.dashboardId,
    );

    expect(saved.snapshot).toEqual(snapshot);
    expect(saved.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("preserves multiple dashboard sessions", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    const sessions = await getLocalSnapshots("test-device");

    expect(sessions).toHaveLength(2);
  });

  it("updates an existing session without duplication", async () => {
    const first = makeSnapshot({
      title: "Original",
    });

    const second = makeSnapshot({
      title: "Updated",
    });

    await saveLocalSnapshot(first);
    await saveLocalSnapshot(second);

    const sessions = await getLocalSnapshots("test-device");

    expect(sessions).toHaveLength(1);
    expect(sessions[0].snapshot).toEqual(second);
  });

  it("returns pending snapshots", async () => {
    await saveLocalSnapshot(makeSnapshot());

    const pending = await getPendingSnapshots();

    expect(pending).toHaveLength(1);
    expect(pending[0].syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("marks acknowledged snapshots as synchronized", async () => {
    const snapshot = makeSnapshot();

    await saveLocalSnapshot(snapshot);

    expect(await markSnapshotSynced(snapshot)).toBe(true);

    const saved = await getLocalSnapshot(
      snapshot.deviceId,
      snapshot.dashboardId,
    );

    expect(saved.syncStatus).toBe(SYNC_STATUS.SYNCED);
    expect(saved.syncedAt).not.toBeNull();

    expect(await getPendingSnapshots()).toEqual([]);
  });

  it("ignores acknowledgements for older snapshots", async () => {
    const first = makeSnapshot({
      title: "Old title",
    });

    const second = makeSnapshot({
      title: "New title",
    });

    await saveLocalSnapshot(first);
    await saveLocalSnapshot(second);

    expect(await markSnapshotSynced(first)).toBe(false);

    const saved = await getLocalSnapshot(second.deviceId, second.dashboardId);

    expect(saved.snapshot).toEqual(second);
    expect(saved.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("retains snapshots after closing the database connection", async () => {
    const snapshot = makeSnapshot();

    await saveLocalSnapshot(snapshot);

    db.close();
    await db.open();

    const restored = await getLocalSnapshot(
      snapshot.deviceId,
      snapshot.dashboardId,
    );

    expect(restored.snapshot).toEqual(snapshot);
  });

  it("restores complete editor state", async () => {
    const snapshot = makeSnapshot();

    await saveLocalSnapshot(snapshot);

    const saved = await getLocalSnapshot(
      snapshot.deviceId,
      snapshot.dashboardId,
    );

    const restored = restoreSnapshot(saved.snapshot);

    expect(restored).toMatchObject({
      dashboardId: 1,
      title: "Sales Dashboard",
      step: 2,
      selectedWidgetId: "w1",
      scrollPosition: 350,
      unsavedChanges: 2,
      baseVersion: 1,
    });

    expect(restored.widgets).toEqual(snapshot.state.document.widgets);
  });

  it("rejects invalid snapshots", async () => {
    const snapshot = makeSnapshot();

    snapshot.state.workflow.step = 999;

    await expect(saveLocalSnapshot(snapshot)).rejects.toThrow();
  });

  it("deletes only the requested dashboard session", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    await deleteLocalSnapshot("test-device", 1);

    expect(await getLocalSnapshot("test-device", 1)).toBeUndefined();

    expect(await getLocalSnapshot("test-device", 2)).toBeDefined();
  });
});
