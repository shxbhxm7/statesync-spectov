import { describe, it, expect, beforeEach, vi } from "vitest";
import { orderDevices, saveDeviceName } from "./devicePreferences.js";
import { getDeviceId, getDeviceName } from "./deviceId.js";

beforeEach(() => {
  const values = new Map([["statesync_device_id", "current"]]);
  vi.stubGlobal("localStorage", { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
});

describe("device preferences", () => {
  it("puts current device first, sorts others, and preserves input", () => {
    const devices = [{ device_id: "old", updated_at: "2025-01-01" }, { device_id: "current", device_name: "Stale" }, { device_id: "new", updated_at: "2026-01-01" }];
    expect(orderDevices(devices, "current", "Local").map(d => d.device_id)).toEqual(["current", "new", "old"]);
    expect(orderDevices(devices, "current", "Local")[0].device_name).toBe("Local");
    expect(devices[0].device_id).toBe("old");
  });
  it("includes current device even without server records", () => {
    expect(orderDevices([], "current", "Local")).toEqual([{ device_id: "current", device_name: "Local", updated_at: null }]);
  });
  it("renames without changing identity", () => {
    expect(saveDeviceName("  Demo laptop  ")).toBe("Demo laptop");
    expect(getDeviceName()).toBe("Demo laptop");
    expect(getDeviceId()).toBe("current");
  });
  it("rejects blank and oversized names", () => {
    expect(() => saveDeviceName("  ")).toThrow();
    expect(() => saveDeviceName("x".repeat(101))).toThrow();
  });
});
