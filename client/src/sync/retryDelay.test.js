import { describe, expect, it } from "vitest";

import { calculateRetryDelay } from "./retryDelay.js";

describe("Exponential retry delay", () => {
  it.each([
    [1, 1000],
    [2, 2000],
    [3, 4000],
    [4, 8000],
    [5, 16000],
    [6, 32000],
    [7, 60000],
    [8, 60000],
  ])("calculates delay after failure %i", (failureCount, expected) => {
    expect(
      calculateRetryDelay(failureCount, {
        jitterRatio: 0,
      }),
    ).toBe(expected);
  });

  it("applies minimum jitter", () => {
    expect(
      calculateRetryDelay(1, {
        random: () => 0,
      }),
    ).toBe(750);
  });

  it("applies midpoint jitter", () => {
    expect(
      calculateRetryDelay(1, {
        random: () => 0.5,
      }),
    ).toBe(875);
  });

  it("applies maximum jitter", () => {
    expect(
      calculateRetryDelay(1, {
        random: () => 1,
      }),
    ).toBe(1000);
  });

  it("honors a longer server Retry-After delay", () => {
    expect(
      calculateRetryDelay(1, {
        retryAfterMs: 120_000,
        random: () => 1,
      }),
    ).toBe(120_000);
  });

  it("does not shorten backoff for a smaller Retry-After", () => {
    expect(
      calculateRetryDelay(3, {
        retryAfterMs: 1000,
        random: () => 1,
      }),
    ).toBe(4000);
  });

  it("ignores invalid Retry-After values", () => {
    expect(
      calculateRetryDelay(1, {
        retryAfterMs: -1000,
        random: () => 1,
      }),
    ).toBe(1000);
  });

  it("supports custom retry configuration", () => {
    expect(
      calculateRetryDelay(3, {
        baseDelayMs: 500,
        maxDelayMs: 1500,
        jitterRatio: 0,
      }),
    ).toBe(1500);
  });

  it("handles very large failure counts", () => {
    expect(
      calculateRetryDelay(1000, {
        random: () => 1,
      }),
    ).toBe(60_000);
  });

  it.each([0, -1, 1.5, NaN, Infinity])(
    "rejects invalid failure count %s",
    (failureCount) => {
      expect(() => calculateRetryDelay(failureCount)).toThrow(RangeError);
    },
  );

  it("rejects invalid delay configuration", () => {
    expect(() =>
      calculateRetryDelay(1, {
        baseDelayMs: 2000,
        maxDelayMs: 1000,
      }),
    ).toThrow(RangeError);
  });

  it("rejects invalid jitter configuration", () => {
    expect(() =>
      calculateRetryDelay(1, {
        jitterRatio: 1.5,
      }),
    ).toThrow(RangeError);
  });

  it("rejects invalid random samples", () => {
    expect(() =>
      calculateRetryDelay(1, {
        random: () => -1,
      }),
    ).toThrow(RangeError);
  });
});
