import { describe, it, expect } from "vitest";

import { initialState } from "./StateEngine.js";

import { createSnapshot, toStateRequest } from "./snapshot.js";

const context = {
  deviceId: "test-device",
  deviceName: "Test Laptop",
};

const editorState = {
  ...initialState,
  dashboardId: 2,
  title: "Sales Dashboard",
  step: 2,
  widgets: [
    {
      id: "widget-1",
      type: "bar",
      title: "Monthly Sales",
    },
  ],
  selectedWidgetId: "widget-1",
  scrollPosition: 350,
  unsavedChanges: 3,
  baseVersion: 2,
};

describe("Snapshot serialization", () => {
  it("preserves the working document", () => {
    const { state } = createSnapshot(editorState, context);

    expect(state.document.title).toBe(editorState.title);

    expect(state.document.widgets).toEqual(editorState.widgets);

    expect(state.document.unsavedChanges).toBe(3);

    expect(state.document.baseVersion).toBe(2);
  });

  it("preserves workflow and UI context", () => {
    const { state } = createSnapshot(editorState, context);

    expect(state.workflow.step).toBe(2);

    expect(state.ui).toEqual({
      selectedWidgetId: "widget-1",
      scrollPosition: 350,
    });

    expect(state.navigation.route).toBe("/editor/2");
  });

  it("rejects an unloaded dashboard", () => {
    expect(() => createSnapshot(initialState, context)).toThrow();
  });

  it("rejects an invalid workflow stage", () => {
    expect(() =>
      createSnapshot({ ...editorState, step: 10 }, context),
    ).toThrow();
  });

  it("rejects an invalid widget selection", () => {
    expect(() =>
      createSnapshot(
        {
          ...editorState,
          selectedWidgetId: "missing-widget",
        },
        context,
      ),
    ).toThrow();
  });

  it("creates a unique snapshot identity", () => {
    const first = createSnapshot(editorState, context);
    const second = createSnapshot(editorState, context);

    expect(first.snapshotId).not.toBe(second.snapshotId);
  });

  it("adapts snapshots to the existing API", () => {
    const snapshot = createSnapshot(editorState, context);

    const request = toStateRequest(snapshot);

    expect(request.deviceId).toBe("test-device");
    expect(request.dashboardId).toBe(2);

    expect(request.state.snapshotId).toBe(snapshot.snapshotId);

    expect(request.state.schemaVersion).toBe(snapshot.schemaVersion);
  });
});
