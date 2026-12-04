import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSyncChannel } from "./syncChannel.js";

import { COORDINATION_CONFIG } from "./coordinationConfig.js";

import { createMockBroadcastChannel } from "../test/mockBroadcastChannel.js";

describe("Cross-tab synchronization channel", () => {
  let Channel;
  let first;
  let second;

  beforeEach(() => {
    Channel = createMockBroadcastChannel();

    first = createSyncChannel({ Channel });
    second = createSyncChannel({ Channel });

    first.start();
    second.start();
  });

  afterEach(() => {
    first.stop();
    second.stop();
  });

  it("delivers queue notifications to another tab", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).toHaveBeenCalledWith({
      version: 1,
      type: "queue_changed",
    });
  });

  it("does not receive its own notifications", async () => {
    const listener = vi.fn();

    first.subscribe(listener);

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).not.toHaveBeenCalled();
  });

  it("supports unsubscribing", async () => {
    const listener = vi.fn();

    const unsubscribe = second.subscribe(listener);

    unsubscribe();

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores unsupported message versions", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    const raw = new Channel(COORDINATION_CONFIG.CHANNEL_NAME);

    raw.postMessage({
      version: 999,
      type: "queue_changed",
    });

    await Promise.resolve();

    raw.close();

    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores unknown message types", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    const raw = new Channel(COORDINATION_CONFIG.CHANNEL_NAME);

    raw.postMessage({
      version: 1,
      type: "unknown",
    });

    await Promise.resolve();

    raw.close();

    expect(listener).not.toHaveBeenCalled();
  });

  it("stops receiving messages after closing", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    second.stop();

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).not.toHaveBeenCalled();
  });

  it("supports restarting a closed channel", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    second.stop();
    second.start();

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("ignores duplicate start calls", async () => {
    const listener = vi.fn();

    second.subscribe(listener);

    second.start();
    second.start();

    first.notifyQueueChanged();

    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports browsers without BroadcastChannel", () => {
    const channel = createSyncChannel({
      Channel: null,
    });

    expect(channel.supported).toBe(false);

    channel.start();

    expect(channel.notifyQueueChanged()).toBe(false);

    channel.stop();
  });
});
