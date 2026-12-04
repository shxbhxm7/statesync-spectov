import { vi } from "vitest";

import { createEngineStateStore } from "../sync/engineStateStore.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";

export function createMockSyncEngine({ online = true } = {}) {
  const store = createEngineStateStore();

  let activeSubscriptions = 0;

  const start = vi.fn(() => {
    store.updateState({
      running: true,
      online,
      status: online ? ENGINE_STATUS.IDLE : ENGINE_STATUS.OFFLINE,
    });
  });

  const stop = vi.fn(() => {
    store.updateState({
      running: false,
      status: ENGINE_STATUS.STOPPED,
      activeSnapshot: null,
      nextRetryAt: null,
    });
  });

  const subscribe = vi.fn((listener) => {
    const unsubscribe = store.subscribe(listener);

    activeSubscriptions += 1;

    let subscribed = true;

    return () => {
      if (!subscribed) {
        return;
      }

      subscribed = false;

      activeSubscriptions -= 1;

      unsubscribe();
    };
  });

  const engine = {
    start,
    stop,
    subscribe,
    getState: store.getState,

    flush: vi.fn(async () => {}),
    wake: vi.fn(),
    notifyQueueChanged: vi.fn(),
  };

  return {
    engine,

    createEngine: vi.fn(() => engine),

    updateState: store.updateState,

    getActiveSubscriptions() {
      return activeSubscriptions;
    },
  };
}
