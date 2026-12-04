import { createEngineState } from "./syncEngineConfig.js";

export function createEngineStateStore() {
  let state = Object.freeze(createEngineState());

  const listeners = new Set();

  function getState() {
    return state;
  }

  function updateState(changes) {
    const changed = Object.keys(changes).some(
      (key) => !Object.is(state[key], changes[key]),
    );

    if (!changed) {
      return state;
    }

    state = Object.freeze({
      ...state,
      ...changes,
    });

    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        console.error("SyncEngine subscriber failed", error);
      }
    }

    return state;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Subscriber must be a function");
    }

    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  }

  return {
    getState,
    updateState,
    subscribe,
  };
}
