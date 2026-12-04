import { describe, expect, it } from "vitest";

import { CAPTURE_STATUS, resolveCaptureStatus } from "./captureStatus.js";

import { SYNC_STATUS } from "../storage/syncStatus.js";

function makeRecord(syncStatus = SYNC_STATUS.PENDING) {
  return {
    deviceId: "test-device",
    dashboardId: 1,
    revision: 3,
    syncStatus,

    snapshot: {
      snapshotId: "snapshot-3",
    },
  };
}

function resolve(overrides = {}) {
  return resolveCaptureStatus({
    localStatus: CAPTURE_STATUS.PENDING,
    record: makeRecord(),
    online: true,
    activeSnapshot: null,

    ...overrides,
  });
}

describe("Capture status resolution", () => {
  it("reports idle before capture begins", () => {
    expect(
      resolve({
        localStatus: CAPTURE_STATUS.IDLE,
      }),
    ).toBe(CAPTURE_STATUS.IDLE);
  });

  it("prioritizes an ongoing local write", () => {
    expect(
      resolve({
        localStatus: CAPTURE_STATUS.LOCAL_SAVING,
        record: makeRecord(SYNC_STATUS.SYNCED),
      }),
    ).toBe(CAPTURE_STATUS.LOCAL_SAVING);
  });

  it("prioritizes local persistence failures", () => {
    expect(
      resolve({
        localStatus: CAPTURE_STATUS.LOCAL_ERROR,
        record: makeRecord(SYNC_STATUS.SYNCED),
      }),
    ).toBe(CAPTURE_STATUS.LOCAL_ERROR);
  });

  it("reports pending synchronization", () => {
    expect(resolve()).toBe(CAPTURE_STATUS.PENDING);
  });

  it("reports successful synchronization", () => {
    expect(
      resolve({
        record: makeRecord(SYNC_STATUS.SYNCED),
      }),
    ).toBe(CAPTURE_STATUS.SYNCED);
  });

  it("reports locally saved offline work", () => {
    expect(resolve({ online: false })).toBe(CAPTURE_STATUS.OFFLINE);
  });

  it("retains synced status while offline", () => {
    expect(
      resolve({
        online: false,
        record: makeRecord(SYNC_STATUS.SYNCED),
      }),
    ).toBe(CAPTURE_STATUS.SYNCED);
  });

  it("reports active synchronization", () => {
    expect(
      resolve({
        activeSnapshot: {
          deviceId: "test-device",
          dashboardId: 1,
          revision: 3,
          snapshotId: "snapshot-3",
        },
      }),
    ).toBe(CAPTURE_STATUS.SYNCING);
  });

  it("ignores synchronization of older revisions", () => {
    expect(
      resolve({
        activeSnapshot: {
          deviceId: "test-device",
          dashboardId: 1,
          revision: 2,
          snapshotId: "snapshot-2",
        },
      }),
    ).toBe(CAPTURE_STATUS.PENDING);
  });

  it("ignores synchronization of other dashboards", () => {
    expect(
      resolve({
        activeSnapshot: {
          deviceId: "test-device",
          dashboardId: 2,
          revision: 3,
          snapshotId: "snapshot-3",
        },
      }),
    ).toBe(CAPTURE_STATUS.PENDING);
  });

  it("reports scheduled retries", () => {
    expect(
      resolve({
        record: makeRecord(SYNC_STATUS.RETRY_WAIT),
      }),
    ).toBe(CAPTURE_STATUS.RETRY_WAIT);
  });

  it("reports permanent failures", () => {
    expect(
      resolve({
        record: makeRecord(SYNC_STATUS.FAILED),
      }),
    ).toBe(CAPTURE_STATUS.FAILED);
  });

  it("reports revision conflicts", () => {
    expect(
      resolve({
        record: makeRecord(SYNC_STATUS.CONFLICT),
      }),
    ).toBe(CAPTURE_STATUS.CONFLICT);
  });

  it("does not report missing records as synchronized", () => {
    expect(resolve({ record: null })).toBe(CAPTURE_STATUS.PENDING);
  });
});
