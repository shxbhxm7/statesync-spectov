export function makeEditorState(overrides = {}) {
  return {
    dashboardId: 1,
    title: "Test Dashboard",
    step: 0,
    widgets: [],
    selectedWidgetId: null,
    scrollPosition: 0,
    unsavedChanges: 0,
    baseVersion: 1,

    ...overrides,
  };
}
