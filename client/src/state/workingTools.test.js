import { describe, it, expect } from "vitest";
import { initialState, stateReducer } from "./StateEngine.js";
import { createSnapshot, restoreSnapshot } from "./snapshot.js";
const context = { deviceId: "test-device", deviceName: "Test device" };
const base = { ...initialState, dashboardId: 1, widgets: [{ id: "w1", type: "bar", title: "Old" }] };
describe("Recoverable working tools", () => {
  it("round trips calculation inputs and unapplied configuration", () => {
    const state = { ...base, calculations: { first: "12", second: "8" }, unfinishedActions: { widgetDraft: { widgetId: "w1", title: "New" } } };
    expect(restoreSnapshot(createSnapshot(state, context))).toEqual(state);
  });
  it("applies a draft only on explicit action", () => {
    const draft = stateReducer(base, { type: "SET_WIDGET_DRAFT", payload: { widgetId: "w1", title: "New" } });
    expect(draft.widgets[0].title).toBe("Old");
    const applied = stateReducer(draft, { type: "APPLY_WIDGET_DRAFT" });
    expect(applied.widgets[0].title).toBe("New");
    expect(applied.unsavedChanges).toBe(1);
    expect(applied.unfinishedActions).toEqual({});
  });
  it("does not apply a draft for a removed widget", () => {
    const state = { ...base, unfinishedActions: { widgetDraft: { widgetId: "missing", title: "New" } } };
    expect(stateReducer(state, { type: "APPLY_WIDGET_DRAFT" })).toBe(state);
  });
});
