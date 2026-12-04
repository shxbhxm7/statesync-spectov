import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "../storage/database.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
} from "../storage/snapshotStorage.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import {
  acknowledgeSnapshot,
  scheduleSnapshotRetry,
} from "../storage/syncQueue.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { ApiError, API_ERROR } from "../errors/ApiError.js";

import { processSnapshot } from "./processSnapshot.js";

import { SYNC_RESULT } from "./syncResult.js";

const NOW = 10_000;
const DEVICE_ID = "processor-test-device";

function createRecord() {
  return saveLocalSnapshot(makeSnapshot({ deviceId: DEVICE_ID }));
}

function readRecord() {
  return getLocalSnapshot(DEVICE_ID, 1);
}

function networkError() {
  return new ApiError("Network unavailable", {
    code: API_ERROR.NETWORK,
  });
}

function process(record, overrides = {}) {
  return processSnapshot(record, {
    clock: () => NOW,
    random: () => 1,
    isOnline: () => true,
    transport: vi.fn().mockResolvedValue({
      revision: record.revision,
    }),
    ...overrides,
  });
}

describe("Snapshot processor", () => {
  beforeEach(async () => {
    await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
      await db.snapshots.clear();
      await db.revisionCounters.clear();
    });
  });

  it("uploads and acknowledges a pending snapshot", async () => {
    const record = await createRecord();

    const transport = vi.fn().mockResolvedValue({
      revision: record.revision,
    });

    const result = await process(record, {
      transport,
    });

    expect(result.outcome).toBe(SYNC_RESULT.SYNCED);

    expect(transport).toHaveBeenCalledTimes(1);

    expect(await readRecord()).toMatchObject({
      syncStatus: "synced",
      revision: record.revision,
      syncedAt: NOW,
      attemptCount: 0,
    });
  });

  it("does not upload while offline", async () => {
    const record = await createRecord();
    const transport = vi.fn();

    const result = await process(record, {
      transport,
      isOnline: () => false,
    });

    expect(result.outcome).toBe(SYNC_RESULT.DEFERRED);

    expect(transport).not.toHaveBeenCalled();

    expect(await readRecord()).toEqual(record);
  });

  it("skips synchronized records", async () => {
    const record = await createRecord();

    await acknowledgeSnapshot(getSnapshotIdentity(record));

    const transport = vi.fn();

    const result = await process(record, {
      transport,
    });

    expect(result.outcome).toBe(SYNC_RESULT.SKIPPED);

    expect(transport).not.toHaveBeenCalled();
  });

  it("skips retries that are not due", async () => {
    const record = await createRecord();

    await scheduleSnapshotRetry(
      getSnapshotIdentity(record),
      networkError(),
      NOW + 5000,
      NOW,
    );

    const transport = vi.fn();

    const result = await process(record, {
      transport,
    });

    expect(result.outcome).toBe(SYNC_RESULT.SKIPPED);

    expect(transport).not.toHaveBeenCalled();
  });

  it("processes retries when they become due", async () => {
    const record = await createRecord();

    await scheduleSnapshotRetry(
      getSnapshotIdentity(record),
      networkError(),
      NOW,
      NOW - 1000,
    );

    const result = await process(record);

    expect(result.outcome).toBe(SYNC_RESULT.SYNCED);

    expect((await readRecord()).attemptCount).toBe(0);
  });

  it("persists retry metadata after a network failure", async () => {
    const record = await createRecord();

    const result = await process(record, {
      transport: vi.fn().mockRejectedValue(networkError()),
    });

    expect(result.outcome).toBe(SYNC_RESULT.RETRY_SCHEDULED);

    expect(await readRecord()).toMatchObject({
      syncStatus: "retry_wait",
      attemptCount: 1,
      nextRetryAt: NOW + 1000,
      revision: record.revision,
    });
  });

  it("honors server Retry-After instructions", async () => {
    const record = await createRecord();

    const error = new ApiError("Rate limited", {
      status: 429,
      retryAfterMs: 120_000,
    });

    await process(record, {
      transport: vi.fn().mockRejectedValue(error),
    });

    expect(await readRecord()).toMatchObject({
      syncStatus: "retry_wait",
      nextRetryAt: NOW + 120_000,
      attemptCount: 1,
    });
  });

  it("marks permanent failures without retrying", async () => {
    const record = await createRecord();

    const result = await process(record, {
      transport: vi.fn().mockRejectedValue(
        new ApiError("Invalid request", {
          status: 400,
        }),
      ),
    });

    expect(result.outcome).toBe(SYNC_RESULT.FAILED);

    expect(await readRecord()).toMatchObject({
      syncStatus: "failed",
      attemptCount: 1,
    });
  });

  it("persists revision conflicts separately", async () => {
    const record = await createRecord();

    const result = await process(record, {
      transport: vi.fn().mockRejectedValue(
        new ApiError("Revision conflict", {
          status: 409,
          details: {
            code: "SNAPSHOT_REVISION_CONFLICT",
          },
        }),
      ),
    });

    expect(result.outcome).toBe(SYNC_RESULT.CONFLICT);

    expect((await readRecord()).syncStatus).toBe("conflict");
  });

  it("stops after exhausting the retry budget", async () => {
    const record = await createRecord();

    await db.snapshots.update([DEVICE_ID, 1], { attemptCount: 7 });

    const result = await process(record, {
      transport: vi.fn().mockRejectedValue(networkError()),
    });

    expect(result.outcome).toBe(SYNC_RESULT.FAILED);

    expect(await readRecord()).toMatchObject({
      syncStatus: "failed",
      attemptCount: 8,
    });
  });

  it("does not upload superseded queue records", async () => {
    const oldRecord = await createRecord();
    const newRecord = await createRecord();
    const transport = vi.fn();

    const result = await process(oldRecord, {
      transport,
    });

    expect(result.outcome).toBe(SYNC_RESULT.SUPERSEDED);

    expect(transport).not.toHaveBeenCalled();

    expect(await readRecord()).toEqual(newRecord);
  });

  it("protects newer snapshots from stale acknowledgements", async () => {
    const oldRecord = await createRecord();

    const result = await process(oldRecord, {
      transport: async () => {
        await createRecord();

        return {
          revision: oldRecord.revision,
        };
      },
    });

    expect(result.outcome).toBe(SYNC_RESULT.SUPERSEDED);

    expect(await readRecord()).toMatchObject({
      revision: oldRecord.revision + 1,
      syncStatus: "pending",
    });
  });

  it("protects newer snapshots from stale failures", async () => {
    const oldRecord = await createRecord();

    const result = await process(oldRecord, {
      transport: async () => {
        await createRecord();
        throw networkError();
      },
    });

    expect(result.outcome).toBe(SYNC_RESULT.SUPERSEDED);

    expect(await readRecord()).toMatchObject({
      revision: oldRecord.revision + 1,
      syncStatus: "pending",
      attemptCount: 0,
      lastError: null,
    });
  });

  it("does not upload when already cancelled", async () => {
    const record = await createRecord();
    const controller = new AbortController();
    const transport = vi.fn();

    controller.abort();

    const result = await process(record, {
      signal: controller.signal,
      transport,
    });

    expect(result.outcome).toBe(SYNC_RESULT.DEFERRED);

    expect(transport).not.toHaveBeenCalled();

    expect(await readRecord()).toEqual(record);
  });

  it("does not consume retry attempts on cancellation", async () => {
    const record = await createRecord();

    const result = await process(record, {
      transport: vi.fn().mockRejectedValue(
        new ApiError("Cancelled", {
          code: API_ERROR.ABORTED,
        }),
      ),
    });

    expect(result.outcome).toBe(SYNC_RESULT.DEFERRED);

    expect(await readRecord()).toEqual(record);
  });

  it("preserves pending state when connectivity is lost during upload", async () => {
    const record = await createRecord();
    let online = true;

    const result = await process(record, {
      isOnline: () => online,

      transport: async () => {
        online = false;
        throw networkError();
      },
    });

    expect(result.outcome).toBe(SYNC_RESULT.DEFERRED);

    expect(await readRecord()).toEqual(record);
  });
});
