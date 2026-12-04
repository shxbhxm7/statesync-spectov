import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "./database.js";

import { saveLocalSnapshot } from "./snapshotStorage.js";

import { acknowledgeSnapshot } from "./syncQueue.js";

import { getSnapshotIdentity } from "./snapshotIdentity.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { observeSnapshot } from "./snapshotObserver.js";

describe("Reactive snapshot observation", () => {
  let subscriptions;

  beforeEach(async () => {
    subscriptions = [];

    await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
      await db.snapshots.clear();
      await db.revisionCounters.clear();
    });
  });

  afterEach(() => {
    for (const unsubscribe of subscriptions) {
      unsubscribe();
    }
  });

  function subscribe(overrides = {}) {
    const onChange = vi.fn();

    const unsubscribe = observeSnapshot({
      deviceId: "test-device",
      dashboardId: 1,
      onChange,

      ...overrides,
    });

    subscriptions.push(unsubscribe);

    return onChange;
  }

  it("emits an existing snapshot", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    const listener = subscribe();

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          revision: record.revision,
          syncStatus: "pending",
        }),
      );
    });
  });

  it("reacts to newly persisted snapshots", async () => {
    const listener = subscribe();

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    await saveLocalSnapshot(makeSnapshot());

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          syncStatus: "pending",
        }),
      );
    });
  });

  it("reacts to synchronization acknowledgements", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    const listener = subscribe();

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    await acknowledgeSnapshot(getSnapshotIdentity(record));

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          syncStatus: "synced",
        }),
      );
    });
  });

  it("observes newer snapshot revisions", async () => {
    const first = await saveLocalSnapshot(makeSnapshot());

    const listener = subscribe();

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    await saveLocalSnapshot(makeSnapshot({ title: "Updated Dashboard" }));

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          revision: first.revision + 1,
        }),
      );
    });
  });

  it("observes the requested dashboard session", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    const listener = subscribe({
      dashboardId: 2,
    });

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          dashboardId: 2,
        }),
      );
    });
  });

  it("cleans up the underlying subscription", () => {
    const unsubscribe = vi.fn();

    const stop = observeSnapshot({
      deviceId: "test-device",
      dashboardId: 1,
      onChange: vi.fn(),

      observe: () => ({
        subscribe: () => ({
          unsubscribe,
        }),
      }),
    });

    stop();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("reports observation failures", async () => {
    const error = new Error("Storage read failed");

    const onError = vi.fn();

    subscribe({
      onError,

      readSnapshot: async () => {
        throw error;
      },
    });

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith(error);
    });
  });

  it("rejects invalid listeners", () => {
    expect(() =>
      observeSnapshot({
        deviceId: "test-device",
        dashboardId: 1,
        onChange: null,
      }),
    ).toThrow(TypeError);
  });
});
