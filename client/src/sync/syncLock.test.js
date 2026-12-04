import { describe, expect, it, vi } from "vitest";

import { createSyncLock } from "./syncLock.js";

import { createMockLockManager } from "../test/mockLockManager.js";

describe("Exclusive synchronization lock", () => {
  it("detects Web Locks support", () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    expect(lock.supported).toBe(true);
  });

  it("supports browsers without Web Locks", async () => {
    const lock = createSyncLock({
      lockManager: null,
    });

    expect(lock.supported).toBe(false);

    expect(await lock.runExclusive(async () => 42)).toBe(42);
  });

  it("returns the task result", async () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    expect(await lock.runExclusive(async () => "done")).toBe("done");
  });

  it("serializes tasks across lock instances", async () => {
    const lockManager = createMockLockManager();

    const first = createSyncLock({
      lockManager,
    });

    const second = createSyncLock({
      lockManager,
    });

    const events = [];

    await Promise.all([
      first.runExclusive(async () => {
        events.push("first-start");

        await Promise.resolve();

        events.push("first-end");
      }),

      second.runExclusive(async () => {
        events.push("second-start");

        events.push("second-end");
      }),
    ]);

    expect(events).toEqual([
      "first-start",
      "first-end",
      "second-start",
      "second-end",
    ]);
  });

  it("releases the lock after task failure", async () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    await expect(
      lock.runExclusive(async () => {
        throw new Error("Task failed");
      }),
    ).rejects.toThrow("Task failed");

    expect(await lock.runExclusive(async () => "recovered")).toBe("recovered");
  });

  it("skips already cancelled tasks", async () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    const controller = new AbortController();

    controller.abort();

    const task = vi.fn();

    await lock.runExclusive(task, {
      signal: controller.signal,
    });

    expect(task).not.toHaveBeenCalled();
  });

  it("cancels a task waiting for the lock", async () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    let release;

    const first = lock.runExclusive(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const controller = new AbortController();

    const task = vi.fn();

    const second = lock.runExclusive(task, {
      signal: controller.signal,
    });

    const assertion = expect(second).rejects.toMatchObject({
      name: "AbortError",
    });

    controller.abort();

    await assertion;

    release();

    await first;

    expect(task).not.toHaveBeenCalled();
  });

  it("rejects invalid synchronization tasks", async () => {
    const lock = createSyncLock({
      lockManager: createMockLockManager(),
    });

    await expect(lock.runExclusive(null)).rejects.toThrow(TypeError);
  });
});
