import { COORDINATION_CONFIG } from "./coordinationConfig.js";

export function createSyncLock({
  lockManager = globalThis.navigator?.locks,
  name = COORDINATION_CONFIG.LOCK_NAME,
} = {}) {
  const supported = typeof lockManager?.request === "function";

  async function runExclusive(task, { signal } = {}) {
    if (typeof task !== "function") {
      throw new TypeError("Synchronization task must be a function");
    }

    if (signal?.aborted) {
      return;
    }

    // Compatibility fallback.
    if (!supported) {
      return task();
    }

    const options = {
      mode: "exclusive",

      ...(signal ? { signal } : {}),
    };

    return lockManager.request(name, options, async () => {
      if (signal?.aborted) {
        return;
      }

      return task();
    });
  }

  return {
    supported,
    runExclusive,
  };
}
