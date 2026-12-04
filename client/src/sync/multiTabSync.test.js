import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSyncEngine } from "./SyncEngine.js";

import { createSyncLock } from "./syncLock.js";

import { createSyncChannel } from "./syncChannel.js";

import { SYNC_RESULT } from "./syncResult.js";

import { ENGINE_STATUS } from "./syncEngineConfig.js";

import { createMockLockManager } from "../test/mockLockManager.js";

import { createMockBroadcastChannel } from "../test/mockBroadcastChannel.js";

function makeRecord(dashboardId = 1) {
  return {
    deviceId: "shared-device",
    dashboardId,
    revision: 1,

    snapshot: {
      snapshotId: `snapshot-${dashboardId}`,
    },
  };
}

describe("Multi-tab synchronization", () => {
  let engines;
  let records;
  let lockManager;
  let Channel;
  let processRecord;

  beforeEach(() => {
    vi.useFakeTimers();

    engines = [];
    records = [];

    lockManager = createMockLockManager();

    Channel = createMockBroadcastChannel();

    processRecord = vi.fn(async (record) => {
      records = records.filter(
        (item) => item.dashboardId !== record.dashboardId,
      );

      return {
        outcome: SYNC_RESULT.SYNCED,
      };
    });
  });

  afterEach(() => {
    for (const engine of engines) {
      engine.stop();
    }

    vi.clearAllTimers();

    vi.useRealTimers();
  });

  function createTab(overrides = {}) {
    const engine = createSyncEngine({
      readReady: async ({ limit }) => records.slice(0, limit),

      readNextRetry: async () => null,

      processRecord,

      isOnline: () => true,

      eventTarget: new EventTarget(),

      syncLock: createSyncLock({
        lockManager,
      }),

      syncChannel: createSyncChannel({
        Channel,
      }),

      ...overrides,
    });

    engines.push(engine);

    return engine;
  }

  it("prevents duplicate uploads across tabs", async () => {
    records = [makeRecord()];

    const first = createTab();
    const second = createTab();

    first.start();
    second.start();

    await Promise.all([first.flush(), second.flush()]);

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(records).toEqual([]);
  });

  it("processes multiple sessions without duplicate uploads", async () => {
    records = [makeRecord(1), makeRecord(2), makeRecord(3)];

    const first = createTab();
    const second = createTab();
    const third = createTab();

    first.start();
    second.start();
    third.start();

    await Promise.all([first.flush(), second.flush(), third.flush()]);

    expect(processRecord).toHaveBeenCalledTimes(3);

    expect(records).toEqual([]);
  });

  it("wakes another tab after a queue notification", async () => {
    const first = createTab({
      readReady: async () => [],
    });

    const second = createTab();

    first.start();
    second.start();

    await Promise.all([first.flush(), second.flush()]);

    records = [makeRecord()];

    first.notifyQueueChanged();

    await vi.advanceTimersByTimeAsync(0);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });

  it("allows only one active processor at a time", async () => {
    records = [makeRecord(1), makeRecord(2), makeRecord(3)];

    let active = 0;
    let maximumActive = 0;

    processRecord.mockImplementation(async (record) => {
      active += 1;

      maximumActive = Math.max(maximumActive, active);

      await Promise.resolve();

      records = records.filter(
        (item) => item.dashboardId !== record.dashboardId,
      );

      active -= 1;

      return {
        outcome: SYNC_RESULT.SYNCED,
      };
    });

    const first = createTab();
    const second = createTab();

    first.start();
    second.start();

    await Promise.all([first.flush(), second.flush()]);

    expect(maximumActive).toBe(1);

    expect(processRecord).toHaveBeenCalledTimes(3);
  });

  it("cancels lock acquisition when a waiting tab stops", async () => {
    records = [makeRecord()];

    let release;
    let entered;

    const processingStarted = new Promise((resolve) => {
      entered = resolve;
    });

    processRecord.mockImplementation(async () => {
      entered();

      await new Promise((resolve) => {
        release = resolve;
      });

      records = [];

      return {
        outcome: SYNC_RESULT.SYNCED,
      };
    });

    const first = createTab();
    const second = createTab();

    first.start();
    second.start();

    const firstRun = first.flush();

    await processingStarted;

    const secondRun = second.flush();

    await Promise.resolve();

    expect(second.getState().status).toBe(ENGINE_STATUS.ACQUIRING_LOCK);

    second.stop();

    await secondRun;

    release();

    await firstRun;

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(second.getState().status).toBe(ENGINE_STATUS.STOPPED);
  });

  it("allows another tab to continue after an engine error", async () => {
    records = [makeRecord()];

    const first = createTab({
      readReady: async () => {
        throw new Error("Queue read failed");
      },
    });

    const second = createTab();

    first.start();
    second.start();

    await Promise.all([first.flush(), second.flush()]);

    expect(first.getState().status).toBe(ENGINE_STATUS.ERROR);

    expect(second.getState().status).toBe(ENGINE_STATUS.IDLE);

    expect(processRecord).toHaveBeenCalledTimes(1);
  });
});
