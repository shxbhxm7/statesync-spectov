import { describe, expect, it } from "vitest";

import { ApiError, API_ERROR } from "../errors/ApiError.js";

import { classifySyncError } from "./classifySyncError.js";

import { RETRY_ACTION, RETRY_REASON } from "./retryConfig.js";

describe("Synchronization error classification", () => {
  it.each([
    [API_ERROR.NETWORK, RETRY_ACTION.RETRY, RETRY_REASON.NETWORK],
    [API_ERROR.TIMEOUT, RETRY_ACTION.RETRY, RETRY_REASON.TIMEOUT],
    [API_ERROR.ABORTED, RETRY_ACTION.DEFER, RETRY_REASON.CANCELLED],
    [
      API_ERROR.INVALID_RESPONSE,
      RETRY_ACTION.FAIL,
      RETRY_REASON.INVALID_RESPONSE,
    ],
  ])("classifies API error %s", (code, action, reason) => {
    const error = new ApiError("Test error", { code });

    expect(classifySyncError(error)).toEqual({
      action,
      reason,
    });
  });

  it.each([
    [400, "fail", "client_error"],
    [401, "fail", "authorization_error"],
    [403, "fail", "authorization_error"],
    [404, "fail", "client_error"],
    [408, "retry", "request_timeout"],
    [409, "fail", "client_error"],
    [413, "fail", "client_error"],
    [422, "fail", "client_error"],
    [429, "retry", "rate_limited"],
    [500, "retry", "server_error"],
    [501, "fail", "unknown_error"],
    [502, "retry", "server_error"],
    [503, "retry", "server_error"],
    [504, "retry", "server_error"],
    [505, "fail", "unknown_error"],
  ])("classifies HTTP %i", (status, action, reason) => {
    const error = new ApiError("HTTP failure", { status });

    expect(classifySyncError(error)).toEqual({
      action,
      reason,
    });
  });

  it("recognizes snapshot revision conflicts", () => {
    const error = new ApiError("Revision conflict", {
      status: 409,
      details: {
        code: "SNAPSHOT_REVISION_CONFLICT",
      },
    });

    expect(classifySyncError(error)).toEqual({
      action: RETRY_ACTION.CONFLICT,
      reason: RETRY_REASON.CONFLICT,
    });
  });

  it("recognizes native cancellation errors", () => {
    const error = new Error("Cancelled");

    error.name = "AbortError";

    expect(classifySyncError(error).action).toBe(RETRY_ACTION.DEFER);
  });

  it("does not retry unknown programming errors", () => {
    const error = new TypeError("Unexpected application error");

    expect(classifySyncError(error)).toEqual({
      action: RETRY_ACTION.FAIL,
      reason: RETRY_REASON.UNKNOWN,
    });
  });

  it("handles missing error information", () => {
    expect(classifySyncError(null)).toEqual({
      action: RETRY_ACTION.FAIL,
      reason: RETRY_REASON.UNKNOWN,
    });
  });
});
