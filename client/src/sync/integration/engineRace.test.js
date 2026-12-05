import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearSnapshotDatabase } from "../../test/clearSnapshotDatabase.js";

import { makeSnapshot } from "../../test/snapshotFixture.js";

import { createManualClock } from "../../test/manualClock.js";

import { createControlledTransport } from "../../test/controlledTransport.js";

import { createMockLockManager } from "../../test/mockLockManager.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
} from "../../storage/snapshotStorage.js";

import { SYNC_STATUS } from "../../storage/syncStatus.js";

import { getSnapshotIdentity } from "../../storage/snapshotIdentity.js";

import { getReadySnapshots, getNextRetryAt } from "../../storage/syncQueue.js";

import { ApiError, API_ERROR } from "../../errors/ApiError.js";

import { createSyncEngine } from "../SyncEngine.js";

import { createSyncLock } from "../syncLock.js";

import { createSyncChannel } from "../syncChannel.js";

import { processSnapshot } from "../processSnapshot.js";

import { ENGINE_CONFIG, ENGINE_STATUS } from "../syncEngineConfig.js";

import { SYNC_RESULT } from "../syncResult.js";

const NOW = 10_000;

const DEVICE_ID = "engine-race-device";

// --------------------------------------------------
// Shared snapshot helpers
// --------------------------------------------------

function saveRevision(overrides = {}) {
  return saveLocalSnapshot(
    makeSnapshot({
      deviceId: DEVICE_ID,
      dashboardId: 1,
      ...overrides,
    }),
  );
}

function readCurrent(dashboardId = 1) {
  return getLocalSnapshot(DEVICE_ID, dashboardId);
}

function networkError() {
  return new ApiError("Network unavailable", {
    code: API_ERROR.NETWORK,
  });
}

// --------------------------------------------------
// Integration harness
// --------------------------------------------------

function createHarness() {
  const timer = createManualClock(NOW);

  const controlled = createControlledTransport();

  const eventTarget = new EventTarget();

  const activeProcesses = new Set();

  let online = true;

  const readReady = vi.fn(getReadySnapshots);

  const readNextRetry = vi.fn(getNextRetryAt);

  const processRecord = vi.fn((record, options) => {
    const task = processSnapshot(record, {
      ...options,

      transport: controlled.transport,

      random: () => 1,
    });

    activeProcesses.add(task);

    task.then(
      () => activeProcesses.delete(task),
      () => activeProcesses.delete(task),
    );

    return task;
  });

  const engine = createSyncEngine({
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

    clock: timer.clock,

    setTimer: timer.setTimer,

    clearTimer: timer.clearTimer,
  });

  function setOnline(value) {
    if (online === value) {
      return;
    }

    online = value;

    eventTarget.dispatchEvent(new Event(value ? "online" : "offline"));
  }

  async function advanceAndFlush(duration) {
    timer.advanceBy(duration);

    return engine.flush();
  }

  async function dispose() {
    // Capture the active run before stopping.
    const completion = engine.getState().running ? engine.flush() : null;

    engine.stop();

    controlled.close();

    if (completion) {
      await completion;
    }

    await Promise.allSettled([...activeProcesses]);

    timer.clear();
  }

  return {
    engine,

    timer,

    controlled,

    processRecord,

    readReady,

    readNextRetry,

    setOnline,

    advanceAndFlush,

    dispose,
  };
}

// --------------------------------------------------
// Database and engine lifecycle
// --------------------------------------------------

let harness;

beforeEach(async () => {
  await clearSnapshotDatabase();

  harness = createHarness();
});

afterEach(async () => {
  try {
    await harness?.dispose();
  } finally {
    await clearSnapshotDatabase();
  }
});

// --------------------------------------------------
// 1. Concurrent synchronization requests
// --------------------------------------------------

describe("Concurrent synchronization requests", () => {
  it("shares one active run across simultaneous flush calls", async () => {
    const record = await saveRevision();

    const { engine, controlled, processRecord } = harness;

    engine.start();

    const first = engine.flush();

    const upload = await controlled.waitForUpload();

    const overlapping = Array.from({ length: 10 }, () => engine.flush());

    for (const run of overlapping) {
      expect(run).toBe(first);
    }

    expect(processRecord).toHaveBeenCalledTimes(1);

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.SYNCING,

      activeSnapshot: getSnapshotIdentity(record),
    });

    upload.resolve();

    await Promise.all([first, ...overlapping]);

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.SYNCED,
    });
  });

  it("coalesces repeated wake notifications during an active upload", async () => {
    await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    for (let index = 0; index < 10; index += 1) {
      engine.wake();

      engine.notifyQueueChanged();
    }

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    upload.resolve();

    await run;

    expect(timer.pendingCount()).toBe(1);

    expect(await readCurrent()).toMatchObject({
      syncStatus: SYNC_STATUS.SYNCED,
    });
  });
});

// --------------------------------------------------
// 2. New revisions during active uploads
// --------------------------------------------------

describe("Concurrent state capture and synchronization", () => {
  it("eventually synchronizes a newer revision captured during an upload", async () => {
    const first = await saveRevision({
      title: "Revision One",
    });

    const { engine, controlled, timer } = harness;

    engine.start();

    const firstRun = engine.flush();

    const firstUpload = await controlled.waitForUpload(0);

    const second = await saveRevision({
      title: "Revision Two",
    });

    engine.notifyQueueChanged();

    firstUpload.resolve();

    await firstRun;

    expect(await readCurrent()).toEqual(second);

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.WAITING,

      lastResult: {
        outcome: SYNC_RESULT.SUPERSEDED,
      },

      nextRetryAt: NOW + ENGINE_CONFIG.WAKE_DELAY_MS,
    });

    timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const secondRun = engine.flush();

    const secondUpload = await controlled.waitForUpload(1);

    expect(getSnapshotIdentity(secondUpload.record)).toEqual(
      getSnapshotIdentity(second),
    );

    secondUpload.resolve();

    await secondRun;

    expect(controlled.transport).toHaveBeenCalledTimes(2);

    expect(await readCurrent()).toMatchObject({
      revision: first.revision + 1,

      snapshot: second.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,
    });

    expect(engine.getState().lastResult).toMatchObject({
      outcome: SYNC_RESULT.SYNCED,
    });
  });

  it("preserves the latest revision when an obsolete upload fails", async () => {
    await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    const firstRun = engine.flush();

    const firstUpload = await controlled.waitForUpload(0);

    const second = await saveRevision({
      title: "Latest Working State",
    });

    engine.notifyQueueChanged();

    firstUpload.reject(networkError());

    await firstRun;

    expect(await readCurrent()).toEqual(second);

    expect(engine.getState().lastResult).toMatchObject({
      outcome: SYNC_RESULT.SUPERSEDED,
    });

    timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const secondRun = engine.flush();

    const secondUpload = await controlled.waitForUpload(1);

    secondUpload.resolve();

    await secondRun;

    expect(await readCurrent()).toMatchObject({
      revision: second.revision,

      snapshot: second.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,

      lastError: null,
    });
  });

  it("processes a different dashboard captured during an active upload", async () => {
    const first = await saveRevision({
      dashboardId: 1,
    });

    const { engine, controlled } = harness;

    engine.start();

    const run = engine.flush();

    const firstUpload = await controlled.waitForUpload(0);

    const second = await saveRevision({
      dashboardId: 2,
    });

    engine.notifyQueueChanged();

    firstUpload.resolve();

    const secondUpload = await controlled.waitForUpload(1);

    expect(getSnapshotIdentity(secondUpload.record)).toEqual(
      getSnapshotIdentity(second),
    );

    secondUpload.resolve();

    await run;

    expect(await readCurrent(1)).toMatchObject({
      revision: first.revision,

      syncStatus: SYNC_STATUS.SYNCED,
    });

    expect(await readCurrent(2)).toMatchObject({
      revision: second.revision,

      syncStatus: SYNC_STATUS.SYNCED,
    });

    expect(controlled.transport).toHaveBeenCalledTimes(2);
  });
});

// --------------------------------------------------
// 3. Engine shutdown races
// --------------------------------------------------

describe("Engine shutdown race protection", () => {
  it("aborts the active request when the engine stops", async () => {
    const record = await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    expect(upload.signal.aborted).toBe(false);

    engine.stop();

    expect(upload.signal.aborted).toBe(true);

    upload.reject(
      new ApiError("Request cancelled", {
        code: API_ERROR.ABORTED,
      }),
    );

    await run;

    expect(await readCurrent()).toEqual(record);

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.STOPPED,

      running: false,

      activeSnapshot: null,

      nextRetryAt: null,
    });

    expect(timer.pendingCount()).toBe(0);
  });

  it("does not update stopped engine state after a late successful response", async () => {
    const record = await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    engine.stop();

    const stoppedState = engine.getState();

    // Simulate a response that arrives despite cancellation.
    upload.resolve();

    await run;

    expect(engine.getState()).toEqual(stoppedState);

    expect(timer.pendingCount()).toBe(0);

    // A successful acknowledgement may still be persisted.
    // It must not change the stopped engine lifecycle.
    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.SYNCED,
    });
  });

  it("does not process remaining dashboard sessions after stopping", async () => {
    await saveRevision({
      dashboardId: 1,
    });

    const second = await saveRevision({
      dashboardId: 2,
    });

    const { engine, controlled } = harness;

    engine.start();

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    expect(upload.record.dashboardId).toBe(1);

    engine.stop();

    upload.resolve();

    await run;

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    expect(await readCurrent(2)).toEqual(second);

    expect(engine.getState().status).toBe(ENGINE_STATUS.STOPPED);
  });
});

// --------------------------------------------------
// 4. Stop and restart generation protection
// --------------------------------------------------

describe("Engine restart generation protection", () => {
  it("ignores obsolete lifecycle results after stopping and restarting", async () => {
    const first = await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    const oldRun = engine.flush();

    const oldUpload = await controlled.waitForUpload(0);

    engine.stop();

    expect(oldUpload.signal.aborted).toBe(true);

    const second = await saveRevision({
      title: "State After Restart",
    });

    engine.start();

    const restartedState = engine.getState();

    oldUpload.resolve();

    await oldRun;

    expect(engine.getState()).toEqual(restartedState);

    expect(await readCurrent()).toEqual(second);

    expect(timer.pendingCount()).toBe(1);

    timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const newRun = engine.flush();

    const newUpload = await controlled.waitForUpload(1);

    expect(newUpload.signal.aborted).toBe(false);

    expect(newUpload.record.revision).toBe(first.revision + 1);

    newUpload.resolve();

    await newRun;

    expect(await readCurrent()).toMatchObject({
      revision: second.revision,

      snapshot: second.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,
    });

    expect(engine.getState()).toMatchObject({
      running: true,

      status: ENGINE_STATUS.IDLE,

      lastResult: {
        outcome: SYNC_RESULT.SYNCED,
      },
    });
  });
});

// --------------------------------------------------
// 5. Scheduled work and lifecycle cleanup
// --------------------------------------------------

describe("Scheduled synchronization cleanup", () => {
  it("cancels pending scheduled synchronization when stopped", async () => {
    const record = await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    expect(timer.pendingCount()).toBe(1);

    engine.stop();

    expect(timer.pendingCount()).toBe(0);

    timer.advanceBy(60_000);

    await engine.flush();

    expect(controlled.transport).not.toHaveBeenCalled();

    expect(await readCurrent()).toEqual(record);
  });

  it("does not schedule duplicate startup timers", async () => {
    await saveRevision();

    const { engine, controlled, timer } = harness;

    engine.start();

    engine.start();

    engine.start();

    expect(timer.pendingCount()).toBe(1);

    timer.advanceBy(0);

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    upload.resolve();

    await run;

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    expect(await readCurrent()).toMatchObject({
      syncStatus: SYNC_STATUS.SYNCED,
    });
  });
});
