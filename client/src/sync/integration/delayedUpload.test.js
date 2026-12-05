import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearSnapshotDatabase } from "../../test/clearSnapshotDatabase.js";

import { createDeferred } from "../../test/deferred.js";

import { makeSnapshot } from "../../test/snapshotFixture.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
  deleteLocalSnapshot,
} from "../../storage/snapshotStorage.js";

import { SYNC_STATUS } from "../../storage/syncStatus.js";

import { getSnapshotIdentity } from "../../storage/snapshotIdentity.js";

import { scheduleSnapshotRetry } from "../../storage/syncQueue.js";

import { ApiError, API_ERROR } from "../../errors/ApiError.js";

import { processSnapshot } from "../processSnapshot.js";

import { SYNC_RESULT } from "../syncResult.js";

const NOW = 10_000;

const DEVICE_ID = "delayed-upload-device";

const DASHBOARD_ID = 1;

// --------------------------------------------------
// Shared test helpers
// --------------------------------------------------

function saveRevision(overrides = {}) {
  return saveLocalSnapshot(
    makeSnapshot({
      deviceId: DEVICE_ID,
      dashboardId: DASHBOARD_ID,
      ...overrides,
    }),
  );
}

function readCurrent() {
  return getLocalSnapshot(DEVICE_ID, DASHBOARD_ID);
}

function networkError() {
  return new ApiError("Network unavailable", {
    code: API_ERROR.NETWORK,
  });
}

function timeoutError() {
  return new ApiError("Request timed out", {
    status: 408,
  });
}

function conflictError() {
  return new ApiError("Revision conflict", {
    status: 409,
    details: {
      code: "SNAPSHOT_REVISION_CONFLICT",
    },
  });
}

function permanentError() {
  return new ApiError("Invalid request", {
    status: 400,
  });
}

function successResponse(record) {
  return {
    revision: record.revision,
  };
}

function process(record, overrides = {}) {
  return processSnapshot(record, {
    clock: () => NOW,

    random: () => 1,

    isOnline: () => true,

    ...overrides,
  });
}

// --------------------------------------------------
// Controlled asynchronous upload
// --------------------------------------------------

async function withDelayedUpload(record, run) {
  const started = createDeferred();

  const response = createDeferred();

  const transport = vi.fn((uploadedRecord) => {
    started.resolve(uploadedRecord);

    return response.promise;
  });

  const completion = process(record, {
    transport,
  });

  try {
    // Wait until the processor actually reaches
    // the transport boundary.
    const uploadedRecord = await Promise.race([
      started.promise,

      completion.then((result) => {
        throw new Error(`Upload did not start: ${result.outcome}`);
      }),
    ]);

    expect(getSnapshotIdentity(uploadedRecord)).toEqual(
      getSnapshotIdentity(record),
    );

    expect(transport).toHaveBeenCalledTimes(1);

    return await run({
      response,
      completion,
      transport,
    });
  } finally {
    // Prevent an unfinished deferred request
    // from leaking into subsequent tests.
    response.resolve(successResponse(record));

    await completion;
  }
}

function expectSuperseded(result, record) {
  expect(result).toMatchObject({
    ...getSnapshotIdentity(record),

    outcome: SYNC_RESULT.SUPERSEDED,
  });
}

// --------------------------------------------------
// Database lifecycle
// --------------------------------------------------

beforeEach(async () => {
  await clearSnapshotDatabase();
});

afterEach(async () => {
  await clearSnapshotDatabase();
});

// --------------------------------------------------
// 1. Delayed responses after newer local captures
// --------------------------------------------------

describe("Delayed upload response protection", () => {
  it("preserves a newer snapshot after an older upload succeeds", async () => {
    const first = await saveRevision({
      title: "Original Dashboard",
    });

    await withDelayedUpload(first, async ({ response, completion }) => {
      const second = await saveRevision({
        title: "Updated Dashboard",
      });

      expect(second.revision).toBe(first.revision + 1);

      response.resolve(successResponse(first));

      const result = await completion;

      expectSuperseded(result, first);

      expect(await readCurrent()).toEqual(second);

      expect(second.syncStatus).toBe(SYNC_STATUS.PENDING);
    });
  });

  it.each([
    ["network failure", networkError],
    ["request timeout", timeoutError],
    ["revision conflict", conflictError],
    ["permanent failure", permanentError],
  ])(
    "preserves a newer snapshot after a stale %s",
    async (_name, createError) => {
      const first = await saveRevision({
        title: "Original Dashboard",
      });

      await withDelayedUpload(first, async ({ response, completion }) => {
        const second = await saveRevision({
          title: "Newer Working State",
        });

        response.reject(createError());

        const result = await completion;

        expectSuperseded(result, first);

        const stored = await readCurrent();

        expect(stored).toEqual(second);

        expect(stored).toMatchObject({
          revision: first.revision + 1,

          syncStatus: SYNC_STATUS.PENDING,

          attemptCount: 0,

          nextRetryAt: 0,

          lastError: null,
        });
      });
    },
  );
});

// --------------------------------------------------
// 2. Snapshot deletion during an active upload
// --------------------------------------------------

describe("Delayed responses after snapshot deletion", () => {
  it("does not recreate a deleted snapshot after upload success", async () => {
    const record = await saveRevision();

    await withDelayedUpload(record, async ({ response, completion }) => {
      await deleteLocalSnapshot(DEVICE_ID, DASHBOARD_ID);

      response.resolve(successResponse(record));

      const result = await completion;

      expectSuperseded(result, record);

      expect(await readCurrent()).toBeUndefined();
    });
  });

  it("does not recreate a deleted snapshot after upload failure", async () => {
    const record = await saveRevision();

    await withDelayedUpload(record, async ({ response, completion }) => {
      await deleteLocalSnapshot(DEVICE_ID, DASHBOARD_ID);

      response.reject(networkError());

      const result = await completion;

      expectSuperseded(result, record);

      expect(await readCurrent()).toBeUndefined();
    });
  });

  it("protects a recreated snapshot from an earlier upload response", async () => {
    const first = await saveRevision({
      title: "Deleted Dashboard State",
    });

    await withDelayedUpload(first, async ({ response, completion }) => {
      await deleteLocalSnapshot(DEVICE_ID, DASHBOARD_ID);

      const recreated = await saveRevision({
        title: "Recreated Dashboard State",
      });

      expect(recreated.revision).toBe(first.revision + 1);

      response.resolve(successResponse(first));

      const result = await completion;

      expectSuperseded(result, first);

      expect(await readCurrent()).toEqual(recreated);
    });
  });
});

// --------------------------------------------------
// 3. Protection of newer retry metadata
// --------------------------------------------------

describe("Delayed response retry metadata protection", () => {
  it("does not overwrite retry metadata belonging to a newer revision", async () => {
    const first = await saveRevision();

    await withDelayedUpload(first, async ({ response, completion }) => {
      const second = await saveRevision({
        title: "Newer Retryable Snapshot",
      });

      const updated = await scheduleSnapshotRetry(
        getSnapshotIdentity(second),

        new ApiError("Newer upload rate limited", {
          status: 429,
        }),

        NOW + 30_000,

        NOW,
      );

      expect(updated).toBe(true);

      const beforeStaleFailure = await readCurrent();

      expect(beforeStaleFailure).toMatchObject({
        revision: second.revision,

        syncStatus: SYNC_STATUS.RETRY_WAIT,

        attemptCount: 1,

        nextRetryAt: NOW + 30_000,
      });

      response.reject(networkError());

      const result = await completion;

      expectSuperseded(result, first);

      expect(await readCurrent()).toEqual(beforeStaleFailure);
    });
  });
});

// --------------------------------------------------
// 4. Out-of-order upload completion
// --------------------------------------------------

describe("Out-of-order upload responses", () => {
  it("preserves the synchronized latest revision when an older response arrives last", async () => {
    const first = await saveRevision({
      title: "Revision One",
    });

    await withDelayedUpload(
      first,
      async ({ response: firstResponse, completion: firstCompletion }) => {
        const second = await saveRevision({
          title: "Revision Two",
        });

        await withDelayedUpload(
          second,
          async ({
            response: secondResponse,
            completion: secondCompletion,
          }) => {
            // Revision 2 completes before revision 1.
            secondResponse.resolve(successResponse(second));

            const secondResult = await secondCompletion;

            expect(secondResult.outcome).toBe(SYNC_RESULT.SYNCED);

            const synchronized = await readCurrent();

            expect(synchronized).toMatchObject({
              revision: second.revision,

              syncStatus: SYNC_STATUS.SYNCED,

              syncedAt: NOW,

              attemptCount: 0,
            });

            expect(synchronized.snapshot).toEqual(second.snapshot);

            // The obsolete response arrives later.
            firstResponse.resolve(successResponse(first));

            const firstResult = await firstCompletion;

            expectSuperseded(firstResult, first);

            expect(await readCurrent()).toEqual(synchronized);
          },
        );
      },
    );
  });

  it("allows only one acknowledgement when the same revision is uploaded concurrently", async () => {
    const record = await saveRevision();

    await withDelayedUpload(
      record,
      async ({ response: firstResponse, completion: firstCompletion }) => {
        await withDelayedUpload(
          record,
          async ({
            response: secondResponse,
            completion: secondCompletion,
          }) => {
            firstResponse.resolve(successResponse(record));

            const firstResult = await firstCompletion;

            expect(firstResult.outcome).toBe(SYNC_RESULT.SYNCED);

            const synchronized = await readCurrent();

            secondResponse.resolve(successResponse(record));

            const secondResult = await secondCompletion;

            expectSuperseded(secondResult, record);

            expect(await readCurrent()).toEqual(synchronized);

            expect(synchronized).toMatchObject({
              revision: record.revision,

              syncStatus: SYNC_STATUS.SYNCED,

              attemptCount: 0,

              syncedAt: NOW,
            });
          },
        );
      },
    );
  });
});
