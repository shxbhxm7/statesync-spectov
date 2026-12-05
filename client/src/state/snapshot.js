import {
  snapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
} from "@statesync/shared/snapshotSchema.js";

import { captureState } from "./StateEngine.js";
import { getDeviceId, getDeviceName } from "./deviceId.js";
import { createId } from "../utils/createId.js";

export function createSnapshot(editorState, context = {}) {
  const state = captureState(editorState);

  const snapshot = {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,

    snapshotId: createId(),

    deviceId: context.deviceId ?? getDeviceId(),

    dashboardId: state.dashboardId,

    state: {
      deviceName: context.deviceName ?? getDeviceName(),

      capturedAt: new Date().toISOString(),

      navigation: {
        route: `/editor/${state.dashboardId}`,
      },

      workflow: {
        step: state.step,
      },

      document: {
        title: state.title,
        widgets: state.widgets,
        baseVersion: state.baseVersion,
        unsavedChanges: state.unsavedChanges,
      },

      ui: {
        selectedWidgetId: state.selectedWidgetId,
        scrollPosition: state.scrollPosition,
      },

      temporary: {
        calculations: state.calculations,
        unfinishedActions: state.unfinishedActions,
      },
    },
  };

  return snapshotSchema.parse(snapshot);
}

export function toStateRequest(snapshot, revision) {
  const { schemaVersion, snapshotId, deviceId, dashboardId, state } = snapshot;

  return {
    deviceId,
    dashboardId,
    ...(revision !== undefined ? { revision } : {}),
    state: {
      ...state,
      schemaVersion,
      snapshotId,
    },
  };
}

export function restoreSnapshot(snapshot) {
  const validated = snapshotSchema.parse(snapshot);

  const { dashboardId, state } = validated;
  const { document, workflow, ui } = state;

  return {
    dashboardId,
    title: document.title,
    widgets: document.widgets,
    baseVersion: document.baseVersion,
    unsavedChanges: document.unsavedChanges,
    step: workflow.step,
    selectedWidgetId: ui.selectedWidgetId,
    scrollPosition: ui.scrollPosition,
    calculations: state.temporary.calculations,
    unfinishedActions: state.temporary.unfinishedActions,
  };
}
