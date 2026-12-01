import { initialState, stateReducer, captureState } from "./StateEngine.js";
import { describe, it, expect } from "vitest";

const widget = {
  id: "w1",
  type: "bar",
  title: "Sales chart",
};

describe("State management engine", () => {
  it("loads a dashboard", () => {
    const state = stateReducer(initialState, {
      type: "LOAD_DASHBOARD",
      payload: {
        id: 2,
        title: "Sales Dashboard",
        widgets: [],
        version: 3,
      },
    });

    expect(state.dashboardId).toBe(2);
    expect(state.title).toBe("Sales Dashboard");
    expect(state.baseVersion).toBe(3);
    expect(state.unsavedChanges).toBe(0);
  });

  it("updates the dashboard title", () => {
    const state = stateReducer(initialState, {
      type: "SET_TITLE",
      payload: "New title",
    });

    expect(state.title).toBe("New title");
    expect(state.unsavedChanges).toBe(1);
  });

  it("adds and selects a widget", () => {
    const state = stateReducer(initialState, {
      type: "ADD_WIDGET",
      payload: widget,
    });

    expect(state.widgets).toHaveLength(1);
    expect(state.selectedWidgetId).toBe("w1");
    expect(state.unsavedChanges).toBe(1);
  });

  it("does not mutate the previous state", () => {
    stateReducer(initialState, {
      type: "ADD_WIDGET",
      payload: widget,
    });

    expect(initialState.widgets).toEqual([]);
    expect(initialState.unsavedChanges).toBe(0);
  });

  it("removes a selected widget", () => {
    const state = stateReducer(
      {
        ...initialState,
        widgets: [widget],
        selectedWidgetId: "w1",
      },
      {
        type: "REMOVE_WIDGET",
        payload: "w1",
      },
    );

    expect(state.widgets).toEqual([]);
    expect(state.selectedWidgetId).toBeNull();
    expect(state.unsavedChanges).toBe(1);
  });

  it("ignores removal of a missing widget", () => {
    const state = stateReducer(initialState, {
      type: "REMOVE_WIDGET",
      payload: "missing",
    });

    expect(state).toBe(initialState);
  });

  it("updates widget properties", () => {
    const state = stateReducer(
      {
        ...initialState,
        widgets: [widget],
      },
      {
        type: "UPDATE_WIDGET",
        payload: {
          id: "w1",
          changes: {
            title: "Monthly Sales",
          },
        },
      },
    );

    expect(state.widgets[0].title).toBe("Monthly Sales");

    expect(state.unsavedChanges).toBe(1);
  });

  it("selects a widget without changing dirty count", () => {
    const state = stateReducer(
      {
        ...initialState,
        widgets: [widget],
      },
      {
        type: "SELECT_WIDGET",
        payload: "w1",
      },
    );

    expect(state.selectedWidgetId).toBe("w1");
    expect(state.unsavedChanges).toBe(0);
  });

  it("changes the workflow stage", () => {
    const state = stateReducer(initialState, {
      type: "SET_STEP",
      payload: 2,
    });

    expect(state.step).toBe(2);
  });

  it("rejects an invalid workflow stage", () => {
    const state = stateReducer(initialState, {
      type: "SET_STEP",
      payload: 5,
    });

    expect(state.step).toBe(0);
  });

  it("records scroll position", () => {
    const state = stateReducer(initialState, {
      type: "SET_SCROLL",
      payload: 350,
    });

    expect(state.scrollPosition).toBe(350);
    expect(state.unsavedChanges).toBe(0);
  });

  it("marks a dashboard as saved", () => {
    const state = stateReducer(
      {
        ...initialState,
        unsavedChanges: 4,
      },
      {
        type: "MARK_SAVED",
        payload: {
          version: 2,
        },
      },
    );

    expect(state.unsavedChanges).toBe(0);
    expect(state.baseVersion).toBe(2);
  });

  it("captures and restores serialized state", () => {
    const original = {
      ...initialState,
      dashboardId: 2,
      title: "Sales Dashboard",
      step: 2,
      widgets: [widget],
      selectedWidgetId: "w1",
      scrollPosition: 350,
      unsavedChanges: 3,
    };

    const snapshot = captureState(original);

    const serialized = JSON.stringify(snapshot);
    const parsed = JSON.parse(serialized);

    const restored = stateReducer(initialState, {
      type: "RESTORE_STATE",
      payload: parsed,
    });

    expect(restored).toEqual(original);
  });

  it("resets the application state", () => {
    const state = stateReducer(
      {
        ...initialState,
        widgets: [widget],
        step: 3,
        unsavedChanges: 5,
      },
      {
        type: "RESET_STATE",
      },
    );

    expect(state).toEqual(initialState);
  });
});
