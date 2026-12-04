import {
  describe,
  expect,
  it,
} from "vitest";

import {
  ApiError,
  API_ERROR,
} from "../errors/ApiError.js";

import {
  getRetryDecision,
} from "./retryPolicy.js";

import {
  RETRY_ACTION,
  RETRY_REASON,
} from "./retryConfig.js";

const NOW = 10_000;

function networkError() {
  return new ApiError(
    "Network unavailable",
    {
      code: API_ERROR.NETWORK,
    },
  );
}

function decide(error, overrides = {}) {
  return getRetryDecision(error, {
    now: NOW,
    random: () => 1,
    ...overrides,
  });
}

describe("Synchronization retry policy", () => {
  it("schedules the first network retry", () => {
    expect(
      decide(networkError()),
    ).toEqual({
      action: RETRY_ACTION.RETRY,
      reason: RETRY_REASON.NETWORK,
      delayMs: 1000,
      nextRetryAt: 11_000,
      attemptCount: 1,
    });
  });

  it("uses the persisted failure count", () => {
    const result = decide(
      networkError(),
      { attemptCount: 3 },
    );

    expect(result.attemptCount).toBe(4);
    expect(result.delayMs).toBe(8000);
    expect(result.nextRetryAt).toBe(18_000);
  });

  it("allows the final retry before exhaustion", () => {
    const result = decide(
      networkError(),
      { attemptCount: 6 },
    );

    expect(result.action).toBe(
      RETRY_ACTION.RETRY,
    );

    expect(result.attemptCount).toBe(7);
    expect(result.delayMs).toBe(60_000);
  });

  it("stops after exhausting the retry budget", () => {
    const result = decide(
      networkError(),
      { attemptCount: 7 },
    );

    expect(result).toEqual({
      action: RETRY_ACTION.FAIL,
      reason: RETRY_REASON.MAX_ATTEMPTS,
      originalReason: RETRY_REASON.NETWORK,
      delayMs: null,
      nextRetryAt: null,
      attemptCount: 8,
    });
  });

  it("supports custom retry limits", () => {
    const result = decide(
      networkError(),
      {
        attemptCount: 1,
        maxAttempts: 2,
      },
    );

    expect(result.action).toBe(
      RETRY_ACTION.FAIL,
    );

    expect(result.reason).toBe(
      RETRY_REASON.MAX_ATTEMPTS,
    );
  });

  it("does not retry permanent client errors", () => {
    const error = new ApiError(
      "Invalid request",
      { status: 400 },
    );

    const result = decide(error);

    expect(result.action).toBe(
      RETRY_ACTION.FAIL,
    );

    expect(result.nextRetryAt).toBeNull();
    expect(result.attemptCount).toBe(1);
  });

  it("routes revision conflicts separately", () => {
    const error = new ApiError(
      "Revision conflict",
      {
        status: 409,
        details: {
          code: "SNAPSHOT_REVISION_CONFLICT",
        },
      },
    );

    const result = decide(error);

    expect(result.action).toBe(
      RETRY_ACTION.CONFLICT,
    );

    expect(result.nextRetryAt).toBeNull();
  });

  it("does not consume retry attempts on cancellation", () => {
    const error = new ApiError(
      "Cancelled",
      { code: API_ERROR.ABORTED },
    );

    const result = decide(error, {
      attemptCount: 4,
    });

    expect(result.action).toBe(
      RETRY_ACTION.DEFER,
    );

    expect(result.attemptCount).toBe(4);
    expect(result.nextRetryAt).toBeNull();
  });

  it("honors Retry-After for rate limiting", () => {
    const error = new ApiError(
      "Too many requests",
      {
        status: 429,
        retryAfterMs: 120_000,
      },
    );

    const result = decide(error);

    expect(result.delayMs).toBe(120_000);
    expect(result.nextRetryAt).toBe(130_000);
  });

  it("honors Retry-After for unavailable services", () => {
    const error = new ApiError(
      "Service unavailable",
      {
        status: 503,
        retryAfterMs: 30_000,
      },
    );

    const result = decide(error);

    expect(result.action).toBe(
      RETRY_ACTION.RETRY,
    );

    expect(result.delayMs).toBe(30_000);
  });

  it("rejects invalid persisted attempt counts", () => {
    expect(() =>
      decide(networkError(), {
        attemptCount: -1,
      }),
    ).toThrow(RangeError);
  });

  it("rejects invalid retry limits", () => {
    expect(() =>
      decide(networkError(), {
        maxAttempts: 0,
      }),
    ).toThrow(RangeError);
  });

  it("rejects invalid timestamps", () => {
    expect(() =>
      decide(networkError(), {
        now: NaN,
      }),
    ).toThrow(RangeError);
  });

  it("rejects retry timestamp overflow", () => {
    expect(() =>
      decide(networkError(), {
        now: Number.MAX_SAFE_INTEGER,
      }),
    ).toThrow(RangeError);
  });
});
