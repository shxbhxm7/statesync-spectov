export function createManualClock(initialTime = 10_000) {
  let now = initialTime;
  let nextTimerId = 0;

  const timers = new Map();

  function clock() {
    return now;
  }

  function setTimer(callback, delay = 0) {
    const id = ++nextTimerId;

    timers.set(id, {
      callback,
      scheduledAt: now + Math.max(0, delay),
    });

    return id;
  }

  function clearTimer(id) {
    timers.delete(id);
  }

  function advanceBy(duration) {
    if (!Number.isSafeInteger(duration) || duration < 0) {
      throw new RangeError("Invalid clock advancement");
    }

    const target = now + duration;

    while (true) {
      const next = [...timers.entries()]
        .filter(([, timer]) => timer.scheduledAt <= target)
        .sort((a, b) => a[1].scheduledAt - b[1].scheduledAt || a[0] - b[0])[0];

      if (!next) {
        break;
      }

      const [id, timer] = next;

      timers.delete(id);

      now = timer.scheduledAt;

      timer.callback();
    }

    now = target;
  }

  function pendingCount() {
    return timers.size;
  }

  function clear() {
    timers.clear();
  }

  return {
    clock,
    setTimer,
    clearTimer,
    advanceBy,
    pendingCount,
    clear,
  };
}
