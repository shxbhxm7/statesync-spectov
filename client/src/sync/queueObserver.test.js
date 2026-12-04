import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "../storage/database.js";

import { saveLocalSnapshot } from "../storage/snapshotStorage.js";

import {
  acknowledgeSnapshot,
  markSnapshotFailed,
} from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { createQueueSummary, observeQueue } from "./queueObserver.js";

describe("Reactive synchronization queue", () => {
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

  function subscribe(onChange) {
    const unsubscribe = observeQueue({
      onChange,
    });

    subscriptions.push(unsubscribe);

    return unsubscribe;
  }

  it("creates an empty queue summary", () => {
    expect(createQueueSummary()).toEqual({
      pending: 0,
      synced: 0,
      retry_wait: 0,
      failed: 0,
      conflict: 0,
      total: 0,
      outstanding: 0,
    });
  });

  it("emits the initial queue summary", async () => {
    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(createQueueSummary());
    });
  });

  it("reacts to newly persisted snapshots", async () => {
    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    await saveLocalSnapshot(makeSnapshot());

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 1,
          total: 1,
          outstanding: 1,
        }),
      );
    });
  });

  it("reacts to successful acknowledgements", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 1,
        }),
      );
    });

    await acknowledgeSnapshot(getSnapshotIdentity(record));

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 0,
          synced: 1,
          outstanding: 0,
        }),
      );
    });
  });

  it("reacts to permanent failures", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });

    await markSnapshotFailed(
      getSnapshotIdentity(record),
      new Error("Permanent failure"),
    );

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 0,
          failed: 1,
          outstanding: 1,
        }),
      );
    });
  });

  it("counts multiple dashboard sessions", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 2,
          total: 2,
        }),
      );
    });
  });

  it("does not count newer revisions as additional sessions", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    const listener = vi.fn();

    subscribe(listener);

    await vi.waitFor(() => {
      expect(listener).toHaveBeenLastCalledWith(
        expect.objectContaining({
          pending: 1,
          total: 1,
        }),
      );
    });
  });

  it("unsubscribes from the underlying observable", () => {
    const unsubscribe = vi.fn();

    const observe = vi.fn(() => ({
      subscribe: () => ({
        unsubscribe,
      }),
    }));

    const stop = observeQueue({
      onChange: vi.fn(),
      observe,
    });

    stop();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("reports observation errors", async () => {
    const error = new Error("IndexedDB read failed");

    const onError = vi.fn();

    const unsubscribe = observeQueue({
      onChange: vi.fn(),

      onError,

      readSummary: async () => {
        throw error;
      },
    });

    subscriptions.push(unsubscribe);

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith(error);
    });
  });

  it("rejects invalid change listeners", () => {
    expect(() =>
      observeQueue({
        onChange: null,
      }),
    ).toThrow(TypeError);
  });
});
