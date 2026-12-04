import { describe, expect, it } from "vitest";

import { SYNC_STATUS } from "../storage/syncStatus.js";

import { ENGINE_STATUS } from "./syncEngineConfig.js";

import {
  getSessionPresentation,
  getEnginePresentation,
  canRetrySession,
  formatSyncTimestamp,
} from "./syncPresentation.js";

describe("Synchronization presentation", () => {
  it.each(Object.values(SYNC_STATUS))(
    "provides presentation for session status %s",
    (status) => {
      expect(getSessionPresentation(status).label).not.toBe("Unknown");
    },
  );

  it.each(Object.values(ENGINE_STATUS))(
    "provides presentation for engine status %s",
    (status) => {
      expect(getEnginePresentation(status).label).not.toBe("Unknown");
    },
  );

  it.each([SYNC_STATUS.PENDING, SYNC_STATUS.RETRY_WAIT, SYNC_STATUS.FAILED])(
    "allows retry for %s",
    (status) => {
      expect(canRetrySession(status)).toBe(true);
    },
  );

  it.each([SYNC_STATUS.SYNCED, SYNC_STATUS.CONFLICT])(
    "prevents retry for %s",
    (status) => {
      expect(canRetrySession(status)).toBe(false);
    },
  );

  it("handles unknown session statuses safely", () => {
    expect(getSessionPresentation("invalid").label).toBe("Unknown");

    expect(canRetrySession("invalid")).toBe(false);
  });

  it("handles unknown engine statuses safely", () => {
    expect(getEnginePresentation("invalid").label).toBe("Unknown");
  });

  it("does not claim that an idle engine has synced everything", () => {
    expect(getEnginePresentation(ENGINE_STATUS.IDLE).label).toBe(
      "Synchronization ready",
    );
  });

  it.each([null, undefined, 0, -1, NaN])(
    "handles invalid timestamp %s",
    (timestamp) => {
      expect(formatSyncTimestamp(timestamp)).toBe("—");
    },
  );

  it("formats a valid timestamp", () => {
    const timestamp = 1796377731789;

    expect(formatSyncTimestamp(timestamp)).toBe(
      new Date(timestamp).toLocaleString(),
    );
  });
});
