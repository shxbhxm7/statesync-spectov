import { createSyncLock } from "./syncLock.js";

import { createSyncChannel } from "./syncChannel.js";

import { createMockLockManager } from "../test/mockLockManager.js";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSyncEngine } from "./SyncEngine.js";

import { ENGINE_STATUS, ENGINE_CONFIG } from "./syncEngineConfig.js";

import { SYNC_RESULT } from "./syncResult.js";

function makeRecord(dashboardId = 1) {
  return {
    deviceId: "engine-test-device",
    dashboardId,
    revision: 1,

    snapshot: {
      snapshotId: `snapshot-${dashboardId}`,
    },
  };
}

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject,
  };
}

describe("Centralized SyncEngine", () => {
  let engine;
  let eventTarget;
  let online;
  let records;
  let readReady;
  let readNextRetry;
  let processRecord;

  beforeEach(() => {
    vi.useFakeTimers();

    vi.setSystemTime(10_000);

    online = true;
    records = [];

    eventTarget = new EventTarget();

    readReady = vi.fn(async ({ limit }) => records.slice(0, limit));

    readNextRetry = vi.fn(async () => null);

    processRecord = vi.fn(async (record) => {
      records = records.filter(
        (item) => item.dashboardId !== record.dashboardId,
      );

      return {
        outcome: SYNC_RESULT.SYNCED,
      };
    });

    engine = createSyncEngine({
      readReady,
      readNextRetry,
      processRecord,

      syncLock: createSyncLock({
        lockManager: createMockLockManager(),
      }),

      syncChannel: createSyncChannel({
        Channel: null,
      }),

      isOnline: () => online,

      eventTarget,
    });
  });

  afterEach(async () => {
    engine.stop();

    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("starts in the stopped state", () => {
    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.STOPPED,
      running: false,
    });
  });

  it("automatically discovers work on startup", async () => {
    records = [makeRecord()];

    engine.start();

    await vi.advanceTimersByTimeAsync(0);

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(engine.getState().status).toBe(ENGINE_STATUS.IDLE);
  });

  it("processes multiple dashboard sessions", async () => {
    records = [makeRecord(1), makeRecord(2), makeRecord(3)];

    engine.start();

    await engine.flush();

    expect(processRecord).toHaveBeenCalledTimes(3);

    expect(records).toEqual([]);
  });

  it("does not start overlapping queue drains", async () => {
    records = [makeRecord()];

    engine.start();

    const first = engine.flush();
    const second = engine.flush();

    expect(first).toBe(second);

    await first;

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("does not synchronize when started offline", async () => {
    online = false;

    records = [makeRecord()];

    engine.start();

    await engine.flush();

    expect(processRecord).not.toHaveBeenCalled();

    expect(engine.getState().status).toBe(ENGINE_STATUS.OFFLINE);
  });

  it("resumes synchronization on reconnect", async () => {
    online = false;

    records = [makeRecord()];

    engine.start();

    online = true;

    eventTarget.dispatchEvent(new Event("online"));

    await vi.advanceTimersByTimeAsync(0);

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(engine.getState().status).toBe(ENGINE_STATUS.IDLE);
  });

  it("aborts active requests when going offline", async () => {
    records = [makeRecord()];

    const entered = deferred();

    processRecord.mockImplementation(async (_, { signal }) => {
      entered.resolve();

      await new Promise((resolve) => {
        signal.addEventListener("abort", resolve, { once: true });
      });

      return {
        outcome: SYNC_RESULT.DEFERRED,
      };
    });

    engine.start();

    const run = engine.flush();

    await entered.promise;

    online = false;

    eventTarget.dispatchEvent(new Event("offline"));

    await run;

    expect(engine.getState().status).toBe(ENGINE_STATUS.OFFLINE);
  });

  it("wakes when new work is available", async () => {
    engine.start();

    await engine.flush();

    records = [makeRecord()];

    engine.wake();

    await vi.advanceTimersByTimeAsync(ENGINE_CONFIG.WAKE_DELAY_MS);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("coalesces repeated wake requests", async () => {
    engine.start();

    await engine.flush();

    readReady.mockClear();

    engine.wake();
    engine.wake();
    engine.wake();

    await vi.advanceTimersByTimeAsync(ENGINE_CONFIG.WAKE_DELAY_MS);

    expect(readReady).toHaveBeenCalledTimes(1);
  });

  it("schedules the next persisted retry", async () => {
    readNextRetry.mockResolvedValue(15_000);

    engine.start();

    await engine.flush();

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.WAITING,
      nextRetryAt: 15_000,
    });

    records = [makeRecord()];

    readNextRetry.mockResolvedValue(null);

    await vi.advanceTimersByTimeAsync(4999);

    expect(processRecord).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("processes new work before a later retry deadline", async () => {
    readNextRetry.mockResolvedValue(60_000);

    engine.start();

    await engine.flush();

    records = [makeRecord()];

    engine.wake();

    await vi.advanceTimersByTimeAsync(ENGINE_CONFIG.WAKE_DELAY_MS);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("does not hot-loop on deferred records", async () => {
    records = [makeRecord()];

    processRecord.mockResolvedValue({
      outcome: SYNC_RESULT.DEFERRED,
    });

    engine.start();

    await engine.flush();

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(engine.getState().status).toBe(ENGINE_STATUS.WAITING);

    await vi.advanceTimersByTimeAsync(ENGINE_CONFIG.RECOVERY_DELAY_MS - 1);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("backs off when all records are skipped", async () => {
    records = [makeRecord()];

    processRecord.mockResolvedValue({
      outcome: SYNC_RESULT.SKIPPED,
    });

    engine.start();

    await engine.flush();

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(engine.getState().status).toBe(ENGINE_STATUS.WAITING);
  });

  it("recovers from queue discovery errors", async () => {
    readReady.mockRejectedValueOnce(new Error("IndexedDB unavailable"));

    engine.start();

    await engine.flush();

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.ERROR,
      lastError: {
        message: "IndexedDB unavailable",
      },
    });

    await vi.advanceTimersByTimeAsync(ENGINE_CONFIG.RECOVERY_DELAY_MS);

    expect(engine.getState().status).toBe(ENGINE_STATUS.IDLE);
  });

  it("notifies state subscribers", async () => {
    const listener = vi.fn();

    const unsubscribe = engine.subscribe(listener);

    engine.start();

    await engine.flush();

    expect(listener).toHaveBeenCalled();

    unsubscribe();

    listener.mockClear();

    engine.stop();

    expect(listener).not.toHaveBeenCalled();
  });

  it("cancels scheduled work when stopped", async () => {
    records = [makeRecord()];

    engine.start();

    engine.stop();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(processRecord).not.toHaveBeenCalled();

    expect(engine.getState().status).toBe(ENGINE_STATUS.STOPPED);
  });

  it("supports restarting after being stopped", async () => {
    engine.start();

    engine.stop();

    records = [makeRecord()];

    engine.start();

    await engine.flush();

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("ignores duplicate start calls", async () => {
    records = [makeRecord()];

    engine.start();
    engine.start();
    engine.start();

    await vi.advanceTimersByTimeAsync(0);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("does not process work after stop during an active run", async () => {
    records = [makeRecord(1), makeRecord(2)];

    const entered = deferred();
    const completion = deferred();

    processRecord.mockImplementation(async () => {
      entered.resolve();

      return completion.promise;
    });

    engine.start();

    const run = engine.flush();

    await entered.promise;

    engine.stop();

    completion.resolve({
      outcome: SYNC_RESULT.SYNCED,
    });

    await run;

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(engine.getState().status).toBe(ENGINE_STATUS.STOPPED);
  });
});
