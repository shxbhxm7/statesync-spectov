import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createWakeScheduler } from "./wakeScheduler.js";

import { ENGINE_CONFIG } from "./syncEngineConfig.js";

describe("Synchronization wake scheduler", () => {
  let scheduler;
  let onWake;

  beforeEach(() => {
    vi.useFakeTimers();

    vi.setSystemTime(10_000);

    onWake = vi.fn();

    scheduler = createWakeScheduler({
      onWake,
    });
  });

  afterEach(() => {
    scheduler.cancel();

    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("wakes at the scheduled timestamp", async () => {
    scheduler.scheduleAt(15_000);

    await vi.advanceTimersByTimeAsync(4999);

    expect(onWake).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("supports relative delays", async () => {
    scheduler.scheduleAfter(500);

    expect(scheduler.getScheduledAt()).toBe(10_500);

    await vi.advanceTimersByTimeAsync(500);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("replaces a later wake with an earlier wake", async () => {
    scheduler.scheduleAfter(5000);

    scheduler.scheduleAfter(1000);

    await vi.advanceTimersByTimeAsync(1000);

    expect(onWake).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(4000);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("preserves an existing earlier wake", async () => {
    scheduler.scheduleAfter(1000);

    expect(scheduler.scheduleAfter(5000)).toBe(false);

    await vi.advanceTimersByTimeAsync(1000);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("cancels pending wake-ups", async () => {
    scheduler.scheduleAfter(1000);

    scheduler.cancel();

    await vi.advanceTimersByTimeAsync(1000);

    expect(onWake).not.toHaveBeenCalled();

    expect(scheduler.getScheduledAt()).toBeNull();
  });

  it("clears its timestamp after waking", async () => {
    scheduler.scheduleAfter(1000);

    await vi.advanceTimersByTimeAsync(1000);

    expect(scheduler.getScheduledAt()).toBeNull();
  });

  it("handles timestamps already due", async () => {
    scheduler.scheduleAt(9000);

    await vi.advanceTimersByTimeAsync(0);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("supports delays beyond the native timer limit", async () => {
    const maximum = ENGINE_CONFIG.MAX_TIMER_DELAY_MS;

    scheduler.scheduleAfter(maximum + 1000);

    await vi.advanceTimersByTimeAsync(maximum);

    expect(onWake).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);

    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid timestamps", () => {
    expect(() => scheduler.scheduleAt(NaN)).toThrow(RangeError);
  });

  it("rejects negative delays", () => {
    expect(() => scheduler.scheduleAfter(-1)).toThrow(RangeError);
  });
});
