import { SNAPSHOT_SCHEMA_VERSION } from "@statesync/shared/snapshotSchema.js";

export function makeSnapshot({
  deviceId = "test-device",
  dashboardId = 1,
  title = "Test Dashboard",
  snapshotId = crypto.randomUUID(),
} = {}) {
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    deviceId,
    dashboardId,

    state: {
      deviceName: "Test Device",
      capturedAt: new Date().toISOString(),

      navigation: {
        route: `/editor/${dashboardId}`,
      },

      workflow: {
        step: 0,
      },

      document: {
        title,
        widgets: [],
        baseVersion: 1,
        unsavedChanges: 0,
      },

      ui: {
        selectedWidgetId: null,
        scrollPosition: 0,
      },

      temporary: {
        calculations: {},
        unfinishedActions: {},
      },
    },
  };
}
