import { describe, expect, it, vi } from "vitest";

import { createEngineStateStore } from "./engineStateStore.js";

describe("Engine state store", () => {
  it("returns stable references without changes", () => {
    const store = createEngineStateStore();

    const initial = store.getState();

    store.updateState({
      running: false,
    });

    expect(store.getState()).toBe(initial);
  });

  it("creates a new reference after an update", () => {
    const store = createEngineStateStore();

    const initial = store.getState();

    store.updateState({
      running: true,
    });

    expect(store.getState()).not.toBe(initial);

    expect(store.getState().running).toBe(true);
  });

  it("notifies subscribers only when state changes", () => {
    const store = createEngineStateStore();

    const listener = vi.fn();

    store.subscribe(listener);

    store.updateState({ running: false });
    store.updateState({ running: true });
    store.updateState({ running: true });

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports unsubscribing", () => {
    const store = createEngineStateStore();

    const listener = vi.fn();

    const unsubscribe = store.subscribe(listener);

    unsubscribe();

    store.updateState({ running: true });

    expect(listener).not.toHaveBeenCalled();
  });

  it("freezes the top-level state object", () => {
    const store = createEngineStateStore();

    expect(Object.isFrozen(store.getState())).toBe(true);
  });

  it("isolates subscriber failures", () => {
    const store = createEngineStateStore();

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const listener = vi.fn();

    try {
      store.subscribe(() => {
        throw new Error("Subscriber failure");
      });

      store.subscribe(listener);

      store.updateState({
        running: true,
      });

      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
