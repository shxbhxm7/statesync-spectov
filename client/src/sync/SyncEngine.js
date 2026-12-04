import { createSyncLock } from "./syncLock.js";

import { createSyncChannel } from "./syncChannel.js";

import { getReadySnapshots, getNextRetryAt } from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { processSnapshot } from "./processSnapshot.js";

import { SYNC_RESULT } from "./syncResult.js";

import { serializeSyncError } from "./serializeSyncError.js";

import { ENGINE_CONFIG, ENGINE_STATUS } from "./syncEngineConfig.js";

import { createEngineStateStore } from "./engineStateStore.js";

import { createWakeScheduler } from "./wakeScheduler.js";

export function createSyncEngine({
  readReady = getReadySnapshots,
  readNextRetry = getNextRetryAt,
  processRecord = processSnapshot,

  syncLock = createSyncLock(),
  syncChannel = createSyncChannel(),

  isOnline = () => navigator.onLine,

  eventTarget = typeof window !== "undefined" ? window : null,

  clock = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const store = createEngineStateStore();

  let started = false;
  let generation = 0;

  let activeRun = null;
  let controller = null;

  let wakeRequested = false;
  let unsubscribeChannel = null;

  const scheduler = createWakeScheduler({
    clock,
    setTimer,
    clearTimer,

    onWake() {
      void flush();
    },
  });

  function isCurrent(runGeneration) {
    return started && generation === runGeneration;
  }

  function canContinue(runGeneration, signal) {
    return isCurrent(runGeneration) && !signal.aborted && isOnline();
  }

  function reportOffline() {
    store.updateState({
      status: ENGINE_STATUS.OFFLINE,
      online: false,
      activeSnapshot: null,
      nextRetryAt: null,
    });
  }

  function scheduleRecovery() {
    scheduler.scheduleAfter(ENGINE_CONFIG.RECOVERY_DELAY_MS);
  }

  async function scheduleNext(runGeneration) {
    const nextRetryAt = await readNextRetry();

    if (!isCurrent(runGeneration)) {
      return;
    }

    if (!isOnline()) {
      reportOffline();
      return;
    }

    if (nextRetryAt === null) {
      store.updateState({
        status: ENGINE_STATUS.IDLE,
        nextRetryAt: null,
        activeSnapshot: null,
      });

      return;
    }

    store.updateState({
      status: ENGINE_STATUS.WAITING,
      nextRetryAt,
      activeSnapshot: null,
    });

    scheduler.scheduleAt(nextRetryAt);
  }

  async function drainQueue(runGeneration, signal) {
    store.updateState({
      status: ENGINE_STATUS.SYNCING,
      online: true,
      lastError: null,
      nextRetryAt: null,
    });

    while (canContinue(runGeneration, signal)) {
      const records = await readReady({
        now: clock(),
        limit: ENGINE_CONFIG.BATCH_SIZE,
      });

      if (!canContinue(runGeneration, signal)) {
        return;
      }

      if (records.length === 0) {
        await scheduleNext(runGeneration);
        return;
      }

      let madeProgress = false;

      for (const record of records) {
        if (!canContinue(runGeneration, signal)) {
          return;
        }

        store.updateState({
          activeSnapshot: getSnapshotIdentity(record),
        });

        const result = await processRecord(record, {
          signal,
          clock,
          isOnline,
        });

        if (!isCurrent(runGeneration)) {
          return;
        }

        if (signal.aborted || !isOnline()) {
          return;
        }

        store.updateState({
          lastResult: result,
          activeSnapshot: null,

          ...(result.outcome === SYNC_RESULT.SYNCED
            ? { lastSyncAt: clock() }
            : {}),
        });

        if (result.outcome === SYNC_RESULT.DEFERRED) {
          store.updateState({
            status: ENGINE_STATUS.WAITING,
            nextRetryAt: clock() + ENGINE_CONFIG.RECOVERY_DELAY_MS,
          });

          scheduleRecovery();

          return;
        }

        if (
          result.outcome !== SYNC_RESULT.SKIPPED &&
          result.outcome !== SYNC_RESULT.SUPERSEDED
        ) {
          madeProgress = true;
        }
      }

      // Prevent a hot loop if every returned record
      // is stale or otherwise no longer eligible.
      if (!madeProgress) {
        store.updateState({
          status: ENGINE_STATUS.WAITING,
          nextRetryAt: clock() + ENGINE_CONFIG.WAKE_DELAY_MS,
        });

        scheduler.scheduleAfter(ENGINE_CONFIG.WAKE_DELAY_MS);

        return;
      }
    }
  }

  function flush() {
    if (!started) {
      return Promise.resolve();
    }

    if (!isOnline()) {
      scheduler.cancel();
      reportOffline();

      return Promise.resolve();
    }

    if (activeRun) {
      wakeRequested = true;

      return activeRun;
    }

    scheduler.cancel();

    wakeRequested = false;

    const runGeneration = generation;
    const runController = new AbortController();

    controller = runController;

    const task = Promise.resolve()
      .then(() => {
        if (!canContinue(runGeneration, runController.signal)) {
          return;
        }

        store.updateState({
          status: ENGINE_STATUS.ACQUIRING_LOCK,
          online: true,
          activeSnapshot: null,
          nextRetryAt: null,
        });

        return syncLock.runExclusive(
          async () => {
            if (!canContinue(runGeneration, runController.signal)) {
              return;
            }

            await drainQueue(runGeneration, runController.signal);
          },
          {
            signal: runController.signal,
          },
        );
      })
      .catch((error) => {
        if (!isCurrent(runGeneration) || runController.signal.aborted) {
          return;
        }

        store.updateState({
          status: ENGINE_STATUS.ERROR,
          activeSnapshot: null,
          lastError: serializeSyncError(error, clock()),
          nextRetryAt: clock() + ENGINE_CONFIG.RECOVERY_DELAY_MS,
        });

        if (isOnline()) {
          scheduleRecovery();
        }
      })
      .finally(() => {
        if (activeRun === task) {
          activeRun = null;
          controller = null;
        }

        if (!started) {
          return;
        }

        if (!isOnline()) {
          reportOffline();
          return;
        }

        if (generation !== runGeneration || wakeRequested) {
          wakeRequested = false;

          scheduler.scheduleAfter(ENGINE_CONFIG.WAKE_DELAY_MS);
        }
      });

    activeRun = task;

    return task;
  }

  function wake({ immediate = false } = {}) {
    if (!started) {
      return;
    }

    if (!isOnline()) {
      reportOffline();
      return;
    }

    if (activeRun) {
      wakeRequested = true;
      return;
    }

    scheduler.scheduleAfter(immediate ? 0 : ENGINE_CONFIG.WAKE_DELAY_MS);
  }

  function handleOnline() {
    if (!started) {
      return;
    }

    store.updateState({
      online: true,
      status: ENGINE_STATUS.IDLE,
    });

    wake({ immediate: true });
  }

  function handleOffline() {
    if (!started) {
      return;
    }

    scheduler.cancel();

    controller?.abort();

    reportOffline();
  }

  function start() {
    if (started) {
      return;
    }

    started = true;
    generation += 1;

    const online = isOnline();

    store.updateState({
      running: true,
      online,
      status: online ? ENGINE_STATUS.IDLE : ENGINE_STATUS.OFFLINE,
      activeSnapshot: null,
      lastError: null,
      nextRetryAt: null,
    });

    eventTarget?.addEventListener("online", handleOnline);

    eventTarget?.addEventListener("offline", handleOffline);
    syncChannel.start();

    unsubscribeChannel = syncChannel.subscribe(() => {
      wake({ immediate: true });
    });

    if (online) {
      wake({ immediate: true });
    }
  }

  function stop() {
    if (!started) {
      return;
    }

    started = false;
    generation += 1;

    wakeRequested = false;

    scheduler.cancel();

    controller?.abort();
    unsubscribeChannel?.();

    unsubscribeChannel = null;

    syncChannel.stop();
    eventTarget?.removeEventListener("online", handleOnline);

    eventTarget?.removeEventListener("offline", handleOffline);

    store.updateState({
      running: false,
      status: ENGINE_STATUS.STOPPED,
      activeSnapshot: null,
      nextRetryAt: null,
    });
  }
  function notifyQueueChanged() {
    if (!started) {
      return;
    }

    // Wake the current tab.
    wake();

    // Notify other tabs.
    try {
      syncChannel.notifyQueueChanged();
    } catch (error) {
      console.error("Unable to broadcast queue change", error);
    }
  }

  return {
    start,
    stop,
    wake,
    flush,
    notifyQueueChanged,

    getState: store.getState,
    subscribe: store.subscribe,
  };
}
