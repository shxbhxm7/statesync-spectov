import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearSnapshotDatabase } from "../../test/clearSnapshotDatabase.js";

import { makeSnapshot } from "../../test/snapshotFixture.js";

import { createHarness, networkError } from "../../test/syncEngineHarness.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
} from "../../storage/snapshotStorage.js";

import { getSnapshotIdentity } from "../../storage/snapshotIdentity.js";

import { SYNC_STATUS } from "../../storage/syncStatus.js";

import { ENGINE_CONFIG, ENGINE_STATUS } from "../syncEngineConfig.js";

const DEVICE_ID = "offline-recovery-device";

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

function readCurrent(dashboardId = 1) {
  return getLocalSnapshot(DEVICE_ID, dashboardId);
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

describe("Offline synchronization recovery", () => {
  it("preserves pending snapshots when started offline", async () => {
    const record = await saveRevision();

    harness = createHarness({
      initialOnline: false,
    });

    const { engine, timer, controlled } = harness;

    engine.start();

    timer.advanceBy(60_000);

    await engine.flush();

    expect(controlled.transport).not.toHaveBeenCalled();

    expect(await readCurrent()).toEqual(record);

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.OFFLINE,

      online: false,

      running: true,
    });

    expect(timer.pendingCount()).toBe(0);
  });

  it("cancels interrupted uploads without consuming retry attempts", async () => {
    const record = await saveRevision();

    harness = createHarness();

    const { engine, timer, controlled, setOnline } = harness;

    engine.start();

    const run = engine.flush();

    const upload = await controlled.waitForUpload();

    setOnline(false);

    expect(upload.signal.aborted).toBe(true);

    upload.reject(networkError());

    await run;

    expect(await readCurrent()).toEqual(record);

    expect(engine.getState()).toMatchObject({
      status: ENGINE_STATUS.OFFLINE,

      online: false,

      activeSnapshot: null,

      nextRetryAt: null,
    });

    expect(timer.pendingCount()).toBe(0);
  });

  it("synchronizes only the latest revision after offline editing", async () => {
    harness = createHarness({
      initialOnline: false,
    });

    const { engine, timer, controlled, setOnline, waitForState } = harness;

    engine.start();

    let latest;

    for (let index = 1; index <= 5; index += 1) {
      latest = await saveRevision({
        title: `Offline revision ${index}`,
      });

      engine.notifyQueueChanged();
    }

    expect(latest.revision).toBe(5);

    expect(await readCurrent()).toEqual(latest);

    expect(controlled.transport).not.toHaveBeenCalled();

    setOnline(true);

    expect(timer.pendingCount()).toBe(1);

    // Trigger the automatic reconnect timer.
    // No manual flush.
    timer.advanceBy(0);

    const upload = await controlled.waitForUpload();

    expect(getSnapshotIdentity(upload.record)).toEqual(
      getSnapshotIdentity(latest),
    );

    upload.resolve();

    await waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    expect(await readCurrent()).toMatchObject({
      revision: 5,

      snapshot: latest.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,
    });
  });

  it("automatically resumes an interrupted upload after reconnecting", async () => {
    const record = await saveRevision();

    harness = createHarness();

    const { engine, timer, controlled, setOnline, waitForState } = harness;

    engine.start();

    const firstRun = engine.flush();

    const firstUpload = await controlled.waitForUpload(0);

    setOnline(false);

    firstUpload.reject(networkError());

    await firstRun;

    expect(await readCurrent()).toEqual(record);

    setOnline(true);

    timer.advanceBy(0);

    const resumedUpload = await controlled.waitForUpload(1);

    expect(getSnapshotIdentity(resumedUpload.record)).toEqual(
      getSnapshotIdentity(record),
    );

    expect(resumedUpload.signal.aborted).toBe(false);

    resumedUpload.resolve();

    await waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: record.revision,

      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,

      lastError: null,
    });
  });

  it("recovers safely from rapid connectivity changes during an upload", async () => {
    const record = await saveRevision();

    harness = createHarness();

    const { engine, timer, controlled, setOnline, waitForState } = harness;

    engine.start();

    const firstRun = engine.flush();

    const firstUpload = await controlled.waitForUpload(0);

    setOnline(false);
    setOnline(true);
    setOnline(false);
    setOnline(true);

    expect(firstUpload.signal.aborted).toBe(true);

    expect(controlled.transport).toHaveBeenCalledTimes(1);

    firstUpload.reject(networkError());

    await firstRun;

    expect(await readCurrent()).toEqual(record);

    expect(timer.pendingCount()).toBe(1);

    timer.advanceBy(ENGINE_CONFIG.WAKE_DELAY_MS);

    const recoveredUpload = await controlled.waitForUpload(1);

    expect(recoveredUpload.signal.aborted).toBe(false);

    recoveredUpload.resolve();

    await waitForState({
      status: ENGINE_STATUS.IDLE,

      online: true,
    });

    expect(controlled.transport).toHaveBeenCalledTimes(2);

    expect(await readCurrent()).toMatchObject({
      syncStatus: SYNC_STATUS.SYNCED,

      attemptCount: 0,
    });
  });

  it("synchronizes independent offline dashboard sessions on reconnect", async () => {
    const records = [];

    for (const dashboardId of [1, 2, 3]) {
      records.push(
        await saveRevision({
          dashboardId,
          title: `Dashboard ${dashboardId}`,
        }),
      );
    }

    harness = createHarness({
      initialOnline: false,
    });

    const { engine, timer, controlled, setOnline, waitForState } = harness;

    engine.start();

    setOnline(true);

    timer.advanceBy(0);

    const uploadedDashboardIds = [];

    for (let index = 0; index < records.length; index += 1) {
      const upload = await controlled.waitForUpload(index);

      uploadedDashboardIds.push(upload.record.dashboardId);

      upload.resolve();
    }

    await waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(uploadedDashboardIds.sort((a, b) => a - b)).toEqual([1, 2, 3]);

    for (const record of records) {
      expect(await readCurrent(record.dashboardId)).toMatchObject({
        revision: record.revision,

        snapshot: record.snapshot,

        syncStatus: SYNC_STATUS.SYNCED,
      });
    }

    expect(controlled.transport).toHaveBeenCalledTimes(3);
  });

  it("recovers pending offline work through a newly created engine", async () => {
    harness = createHarness({
      initialOnline: false,
    });

    harness.engine.start();

    await saveRevision({
      title: "Initial Offline State",
    });

    const latest = await saveRevision({
      title: "Unfinished Offline Work",
    });

    harness.engine.notifyQueueChanged();

    await harness.dispose();

    // Preserve IndexedDB but create a completely new engine.
    harness = createHarness({
      initialOnline: true,
    });

    const { engine, timer, controlled, waitForState } = harness;

    expect(await readCurrent()).toEqual(latest);

    engine.start();

    timer.advanceBy(0);

    const upload = await controlled.waitForUpload();

    expect(getSnapshotIdentity(upload.record)).toEqual(
      getSnapshotIdentity(latest),
    );

    upload.resolve();

    await waitForState({
      status: ENGINE_STATUS.IDLE,
    });

    expect(await readCurrent()).toMatchObject({
      revision: latest.revision,

      snapshot: latest.snapshot,

      syncStatus: SYNC_STATUS.SYNCED,
    });
  });
});
