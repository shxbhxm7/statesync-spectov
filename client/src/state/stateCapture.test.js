import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { createCaptureController } from "./stateCapture.js";

describe("Capture controller", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces consecutive changes", async () => {
    const persist = vi.fn().mockResolvedValue(null);

    const controller = createCaptureController({
      persist,
      delay: 500,
    });

    controller.schedule({ version: 1 });
    controller.schedule({ version: 2 });
    controller.schedule({ version: 3 });

    expect(persist).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(500);

    expect(persist).toHaveBeenCalledTimes(1);

    expect(persist).toHaveBeenCalledWith({
      version: 3,
    });

    controller.dispose();
  });

  it("flushes immediately when requested", async () => {
    const persist = vi.fn().mockResolvedValue(null);

    const controller = createCaptureController({
      persist,
    });

    controller.schedule({ version: 1 });

    await controller.flush();

    expect(persist).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it("retains failed snapshots for retry", async () => {
    const persist = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(null);

    const controller = createCaptureController({
      persist,
    });

    controller.schedule({ version: 1 });

    await expect(controller.flush()).rejects.toThrow("Network error");

    await controller.flush();

    expect(persist).toHaveBeenCalledTimes(2);

    expect(persist).toHaveBeenLastCalledWith({
      version: 1,
    });

    controller.dispose();
  });

  it("serializes concurrent network writes", async () => {
    let resolveFirst;

    const persist = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(null);

    const controller = createCaptureController({
      persist,
    });

    controller.schedule({ version: 1 });

    const firstFlush = controller.flush();

    await Promise.resolve();

    controller.schedule({ version: 2 });

    const secondFlush = controller.flush();

    expect(persist).toHaveBeenCalledTimes(1);

    resolveFirst();

    await Promise.all([firstFlush, secondFlush]);

    expect(persist).toHaveBeenCalledTimes(2);

    expect(persist).toHaveBeenLastCalledWith({
      version: 2,
    });

    controller.dispose();
  });

  it("stops scheduled capture after disposal", async () => {
    const persist = vi.fn();

    const controller = createCaptureController({
      persist,
    });

    controller.schedule({ version: 1 });

    controller.dispose();

    await vi.advanceTimersByTimeAsync(1000);

    expect(persist).not.toHaveBeenCalled();
  });
});
