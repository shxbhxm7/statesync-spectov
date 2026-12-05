import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { makeSnapshot } from "../test/snapshotFixture.js";
import { clearSnapshotDatabase } from "../test/clearSnapshotDatabase.js";
import { saveLocalSnapshot } from "../storage/snapshotStorage.js";
import { loadEditorSession } from "./sessionService.js";
import { getDashboard, getStateSessions } from "../api.js";

vi.mock("../api.js", () => ({
  getDashboard: vi.fn(),
  getStateSessions: vi.fn(),
}));

vi.mock("../state/deviceId.js", () => ({
  getDeviceId: () => "destination",
  getDeviceName: () => "Destination",
}));

const savedDashboard = {
  id: 1,
  title: "Revenue Dashboard",
  widgets: [],
  version: 1,
};

beforeEach(async () => {
  await clearSnapshotDatabase();

  vi.resetAllMocks();

  getDashboard.mockResolvedValue(savedDashboard);
});

afterEach(clearSnapshotDatabase);

describe("Local-first editor recovery", () => {
  it("restores an existing local working session", async () => {
    await saveLocalSnapshot(
      makeSnapshot({
        deviceId: "destination",
        dashboardId: 1,
      }),
    );

    const action = await loadEditorSession(1);

    expect(action.type).toBe("RESTORE_STATE");
    expect(action.payload.dashboardId).toBe(1);

    expect(getDashboard).not.toHaveBeenCalled();
    expect(getStateSessions).not.toHaveBeenCalled();
  });

  it("opens the saved dashboard when no local session exists", async () => {
    const action = await loadEditorSession(1);

    expect(action).toEqual({
      type: "LOAD_DASHBOARD",
      payload: savedDashboard,
    });

    expect(getDashboard).toHaveBeenCalledTimes(1);
    expect(getStateSessions).not.toHaveBeenCalled();
  });

  it("restores temporary calculation inputs", async () => {
    const snapshot = makeSnapshot({
      deviceId: "destination",
      dashboardId: 1,
    });

    snapshot.state.temporary.calculations = {
      first: "12",
      second: "8",
    };

    await saveLocalSnapshot(snapshot);

    const action = await loadEditorSession(1);

    expect(action.type).toBe("RESTORE_STATE");

    expect(action.payload.calculations).toEqual({
      first: "12",
      second: "8",
    });

    expect(getDashboard).not.toHaveBeenCalled();
  });

  it("restores local work without backend connectivity", async () => {
    getDashboard.mockRejectedValue(new Error("Network unavailable"));

    await saveLocalSnapshot(
      makeSnapshot({
        deviceId: "destination",
        dashboardId: 1,
      }),
    );

    const action = await loadEditorSession(1);

    expect(action.type).toBe("RESTORE_STATE");
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it("does not restore a different dashboard's local session", async () => {
    await saveLocalSnapshot(
      makeSnapshot({
        deviceId: "destination",
        dashboardId: 2,
      }),
    );

    const action = await loadEditorSession(1);

    expect(action.type).toBe("LOAD_DASHBOARD");
    expect(action.payload).toEqual(savedDashboard);
  });

  it("does not restore another device's local session", async () => {
    await saveLocalSnapshot(
      makeSnapshot({
        deviceId: "source",
        dashboardId: 1,
      }),
    );

    const action = await loadEditorSession(1);

    expect(action.type).toBe("LOAD_DASHBOARD");
    expect(getStateSessions).not.toHaveBeenCalled();
  });

  it("forwards the abort signal to the dashboard request", async () => {
    const controller = new AbortController();

    await loadEditorSession(1, {
      signal: controller.signal,
    });

    expect(getDashboard).toHaveBeenCalledWith(1, {
      signal: controller.signal,
    });
  });

  it("propagates backend errors when no local session exists", async () => {
    getDashboard.mockRejectedValue(new Error("Network unavailable"));

    await expect(loadEditorSession(1)).rejects.toThrow("Network unavailable");

    expect(getStateSessions).not.toHaveBeenCalled();
  });
});
