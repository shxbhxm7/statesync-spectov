import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearSnapshotDatabase } from "../../test/clearSnapshotDatabase.js";

import { makeSnapshot } from "../../test/snapshotFixture.js";

import {
  createHarness,
  networkError,
  TEST_NOW,
} from "../../test/syncEngineHarness.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
} from "../../storage/snapshotStorage.js";

import { getSnapshotIdentity } from "../../storage/snapshotIdentity.js";

import { getNextRetryAt, retrySnapshotNow } from "../../storage/syncQueue.js";

import { SYNC_STATUS } from "../../storage/syncStatus.js";

import { ApiError } from "../../errors/ApiError.js";

import { ENGINE_CONFIG, ENGINE_STATUS } from "../syncEngineConfig.js";

import { RETRY_CONFIG, RETRY_REASON } from "../retryConfig.js";

import { SYNC_RESULT } from "../syncResult.js";

const DEVICE_ID = "retry-recovery-device";

let harness;

function saveRevision(overrides = {}) {
  return saveLocalSnapshot(
    makeSnapshot({
      deviceId: DEVICE_ID,
      dashboardId: 1,
      ...overrides,
    }),
  );
}

function readCurrent() {
  return getLocalSnapshot(DEVICE_ID, 1);
}

function permanentError() {
  return new ApiError("Invalid request", {
    status: 400,
  });
}

async function startWithFailure(error = networkError()) {
  const record = await saveRevision();

  harness = createHarness();

  harness.engine.start();

  const run = harness.engine.flush();

  const upload = await harness.controlled.waitForUpload();

  upload.reject(error);

  await run;

  return {
    record,

    stored: await readCurrent(),
  };
}

async function restartEngine(initialTime) {
  await harness.dispose();

  harness = createHarness({
    initialTime,
  });

  harness.engine.start();

  return harness;
}

beforeEach(async () => {
  await clearSnapshotDatabase();
});

afterEach(async () => {
  try {
    await harness?.dispose();
  } finally {
    harness = undefined;

    await clearSnapshotDatabase();
  }
});

describe("Persistent synchronization retry recovery", () => {
  it("persists retry metadata after a temporary failure", async () => {
    const { record, stored } = await startWithFailure();

    expect(stored).toMatchObject({
      revision: record.revision,

      snapshot: record.snapshot,

      syncStatus: SYNC_STATUS.RETRY_WAIT,

      attemptCount: 1,

      nextRetryAt: TEST_NOW + RETRY_CONFIG.BASE_DELAY_MS,

      syncedAt: null,

      lastError: {
        message: "Network unavailable",
      },
    });

    expect(await getNextRetryAt()).toBe(stored.nextRetryAt);

    expect(harness.engine.getState()).toMatchObject({
      status: ENGINE_STATUS.WAITING,

      nextRetryAt: stored.nextRetryAt,

      lastResult: {
        outcome: SYNC_RESULT.RETRY_SCHEDULED,
      },
    });

    expect(harness.timer.pendingCount()).toBe(1);
  });

  it("preserves retry metadata across engine recreation", async () => {
    const { stored } = await startWithFailure();

    await restartEngine(TEST_NOW + 100);

    harness.timer.advanceBy(0);

    await harness.waitForState({
      status: ENGINE_STATUS.WAITING,

      nextRetryAt: stored.nextRetryAt,
    });

    expect(await readCurrent()).toEqual(stored);

    expect(harness.controlled.transport).not.toHaveBeenCalled();
  });

  it("does not retry before the persisted deadline after restart", async () => {
    const { stored } = await startWithFailure();

    const restartTime = TEST_NOW + 200;

    await restartEngine(restartTime);

    harness.timer.advanceBy(0);

    await harness.waitForState({
      status: ENGINE_STATUS.WAITING,

      nextRetryAt: stored.nextRetryAt,
    });

    harness.timer.advanceBy(stored.nextRetryAt - restartTime - 1);

    expect(harness.controlled.transport).not.toHaveBeenCalled();

    expect(await readCurrent()).toEqual(stored);

    // Reach the exact persisted retry deadline.
    harness.timer.advanceBy(1);

    const upload = await harness.controlled.waitForUpload();

    expect(upload.record.attemptCount).toBe(1);

    upload.resolve();

    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,

      nextRetryAt: 0,

      lastError: null,
    });
  });

  it("automatically retries overdue work when a new engine starts", async () => {
    const { record, stored } = await startWithFailure();

    await restartEngine(stored.nextRetryAt + 60_000);

    harness.timer.advanceBy(0);

    const upload = await harness.controlled.waitForUpload();

    expect(getSnapshotIdentity(upload.record)).toEqual(
      getSnapshotIdentity(record),
    );

    expect(upload.record.attemptCount).toBe(1);

    upload.resolve();

    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,
    });
  });

  it("increases retry delays using persisted failure counts", async () => {
    await saveRevision();

    harness = createHarness();

    const { engine, timer, controlled, waitForState } = harness;

    engine.start();

    timer.advanceBy(0);

    const expectedDelays = [1000, 2000, 4000, 8000];

    for (let index = 0; index < expectedDelays.length; index += 1) {
      const upload = await controlled.waitForUpload(index);

      const failureTime = timer.clock();

      const expectedRetryAt = failureTime + expectedDelays[index];

      upload.reject(networkError());

      await waitForState({
        status: ENGINE_STATUS.WAITING,

        nextRetryAt: expectedRetryAt,
      });

      expect(await readCurrent()).toMatchObject({
        syncStatus: SYNC_STATUS.RETRY_WAIT,

        attemptCount: index + 1,

        nextRetryAt: expectedRetryAt,
      });

      if (index < expectedDelays.length - 1) {
        timer.advanceBy(expectedDelays[index]);
      }
    }

    expect(controlled.transport).toHaveBeenCalledTimes(4);
  });

  it("clears failure metadata after a successful scheduled retry", async () => {
    const { record, stored } = await startWithFailure();

    harness.timer.advanceBy(stored.nextRetryAt - harness.timer.clock());

    const retry = await harness.controlled.waitForUpload(1);

    expect(retry.record.attemptCount).toBe(1);

    retry.resolve();

    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      snapshot: record.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,

      syncedAt: harness.timer.clock(),

      attemptCount: 0,

      nextRetryAt: 0,

      lastError: null,
    });

    expect(await getNextRetryAt()).toBeNull();

    expect(harness.timer.pendingCount()).toBe(0);
  });

  it("stops automatic retries after exhausting the failure budget", async () => {
    const record = await saveRevision();

    harness = createHarness();

    const { engine, timer, controlled, waitForState } = harness;

    engine.start();

    timer.advanceBy(0);

    for (let index = 0; index < RETRY_CONFIG.MAX_ATTEMPTS; index += 1) {
      const upload = await controlled.waitForUpload(index);

      upload.reject(networkError());

      const exhausted = index + 1 === RETRY_CONFIG.MAX_ATTEMPTS;

      if (exhausted) {
        await waitForState({
          status: ENGINE_STATUS.IDLE,

          lastResult: {
            outcome: SYNC_RESULT.FAILED,

            decision: {
              reason: RETRY_REASON.MAX_ATTEMPTS,
            },
          },
        });

        break;
      }

      const expectedDelay = Math.min(
        RETRY_CONFIG.BASE_DELAY_MS * 2 ** index,

        RETRY_CONFIG.MAX_DELAY_MS,
      );

      const nextRetryAt = timer.clock() + expectedDelay;

      await waitForState({
        status: ENGINE_STATUS.WAITING,

        nextRetryAt,
      });

      expect(await readCurrent()).toMatchObject({
        attemptCount: index + 1,

        nextRetryAt,
      });

      timer.advanceBy(expectedDelay);
    }

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      snapshot: record.snapshot,

      syncStatus: SYNC_STATUS.FAILED,

      attemptCount: RETRY_CONFIG.MAX_ATTEMPTS,

      nextRetryAt: 0,
    });

    expect(await getNextRetryAt()).toBeNull();

    expect(timer.pendingCount()).toBe(0);

    timer.advanceBy(600_000);

    expect(controlled.transport).toHaveBeenCalledTimes(
      RETRY_CONFIG.MAX_ATTEMPTS,
    );
  });

  it("gives a newly captured revision a fresh retry budget", async () => {
    const { record, stored } = await startWithFailure(permanentError());

    expect(stored.syncStatus).toBe(SYNC_STATUS.FAILED);

    const latest = await saveRevision({
      title: "Corrected Dashboard State",
    });

    expect(latest).toMatchObject({
      revision: record.revision + 1,

      syncStatus: SYNC_STATUS.PENDING,

      attemptCount: 0,

      nextRetryAt: 0,

      lastError: null,
    });

    harness.engine.notifyQueueChanged();

    harness.timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const upload = await harness.controlled.waitForUpload(1);

    expect(getSnapshotIdentity(upload.record)).toEqual(
      getSnapshotIdentity(latest),
    );

    upload.resolve();

    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: latest.revision,

      snapshot: latest.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,
    });
  });

  it("does not automatically retry permanent server failures", async () => {
    const { stored } = await startWithFailure(permanentError());

    expect(stored).toMatchObject({
      syncStatus: SYNC_STATUS.FAILED,

      attemptCount: 1,

      nextRetryAt: 0,
    });

    expect(harness.timer.pendingCount()).toBe(0);

    harness.timer.advanceBy(600_000);

    expect(harness.controlled.transport).toHaveBeenCalledTimes(1);

    expect(await readCurrent()).toEqual(stored);

    await restartEngine(TEST_NOW + 600_000);

    harness.timer.advanceBy(0);

    // Confirm startup discovery actually ran.
    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(harness.readReady).toHaveBeenCalled();

    expect(harness.controlled.transport).not.toHaveBeenCalled();

    expect(await readCurrent()).toEqual(stored);
  });

  it("synchronizes a failed snapshot after a manual retry request", async () => {
    const { record, stored } = await startWithFailure(permanentError());

    expect(stored.syncStatus).toBe(SYNC_STATUS.FAILED);

    const updated = await retrySnapshotNow(getSnapshotIdentity(stored));

    expect(updated).toBe(true);

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.PENDING,

      attemptCount: 0,

      nextRetryAt: 0,

      lastError: null,
    });

    harness.engine.notifyQueueChanged();

    harness.timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const upload = await harness.controlled.waitForUpload(1);

    expect(getSnapshotIdentity(upload.record)).toEqual(
      getSnapshotIdentity(record),
    );

    upload.resolve();

    await harness.waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,
    });
  });
});
