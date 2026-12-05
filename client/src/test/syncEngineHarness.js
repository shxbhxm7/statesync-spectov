import { expect, vi } from "vitest";

import { createManualClock } from "./manualClock.js";

import { createControlledTransport } from "./controlledTransport.js";

import { createMockLockManager } from "./mockLockManager.js";

import { getReadySnapshots, getNextRetryAt } from "../storage/syncQueue.js";

import { createSyncEngine } from "../sync/SyncEngine.js";

import { createSyncLock } from "../sync/syncLock.js";

import { createSyncChannel } from "../sync/syncChannel.js";

import { processSnapshot } from "../sync/processSnapshot.js";

import { ApiError, API_ERROR } from "../errors/ApiError.js";

export const TEST_NOW = 10_000;

export function networkError() {
  return new ApiError("Network unavailable", {
    code: API_ERROR.NETWORK,
  });
}

export function createHarness({
  initialTime = TEST_NOW,
  initialOnline = true,
} = {}) {
  const timer = createManualClock(initialTime);

  const controlled = createControlledTransport();

  const eventTarget = new EventTarget();

  const activeRuns = new Set();

  let online = initialOnline;

  let disposed = false;

  const readReady = vi.fn(getReadySnapshots);

  const readNextRetry = vi.fn(getNextRetryAt);

  const lock = createSyncLock({
    lockManager: createMockLockManager(),
  });

  // Track actual queue drains, including scheduler-driven runs.
  const syncLock = {
    ...lock,

    runExclusive(task, options) {
      const completion = lock.runExclusive(task, options);

      activeRuns.add(completion);

      completion.then(
        () => activeRuns.delete(completion),
        () => activeRuns.delete(completion),
      );

      return completion;
    },
  };

  const processRecord = vi.fn((record, options) =>
    processSnapshot(record, {
      ...options,

      transport: controlled.transport,

      random: () => 1,
    }),
  );

  const engine = createSyncEngine({
    readReady,

    readNextRetry,

    processRecord,

    syncLock,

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
    const next = Boolean(value);

    if (online === next) {
      return;
    }

    online = next;

    eventTarget.dispatchEvent(new Event(online ? "online" : "offline"));
  }

  async function advanceAndFlush(duration) {
    timer.advanceBy(duration);

    return engine.flush();
  }

  async function waitForState(expected) {
    await vi.waitFor(() => {
      expectState(expected);
    });

    return engine.getState();
  }

  function expectState(expected) {
    // Use Vitest assertions through the imported helper below.
    assertState(engine.getState(), expected);
  }

  async function dispose() {
    if (disposed) {
      return;
    }

    disposed = true;

    engine.stop();

    controlled.close();

    // Allow already queued promise callbacks to observe shutdown.
    await Promise.resolve();

    while (activeRuns.size > 0) {
      await Promise.allSettled([...activeRuns]);
    }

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

    waitForState,

    dispose,
  };
}

function assertState(actual, expected) {
  expect(actual).toMatchObject(expected);
}
