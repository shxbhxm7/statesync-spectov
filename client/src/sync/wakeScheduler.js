import { ENGINE_CONFIG } from "./syncEngineConfig.js";

export function createWakeScheduler({
  onWake,
  clock = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let timer = null;
  let scheduledAt = null;

  function cancel() {
    if (timer !== null) {
      clearTimer(timer);
    }

    timer = null;
    scheduledAt = null;
  }

  function arm() {
    const remaining = Math.max(0, scheduledAt - clock());

    timer = setTimer(
      () => {
        timer = null;

        if (clock() < scheduledAt) {
          arm();
          return;
        }

        scheduledAt = null;

        onWake();
      },
      Math.min(remaining, ENGINE_CONFIG.MAX_TIMER_DELAY_MS),
    );
  }

  function scheduleAt(timestamp) {
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw new RangeError("Invalid wake timestamp");
    }

    // Keep an existing earlier wake-up.
    if (scheduledAt !== null && scheduledAt <= timestamp) {
      return false;
    }

    cancel();

    scheduledAt = timestamp;

    arm();

    return true;
  }

  function scheduleAfter(delayMs) {
    if (!Number.isSafeInteger(delayMs) || delayMs < 0) {
      throw new RangeError("Invalid wake delay");
    }

    return scheduleAt(clock() + delayMs);
  }

  function getScheduledAt() {
    return scheduledAt;
  }

  return {
    scheduleAt,
    scheduleAfter,
    getScheduledAt,
    cancel,
  };
}
