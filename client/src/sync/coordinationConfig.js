import { workspace } from "../state/workspaceScope.js";
export const COORDINATION_CONFIG = Object.freeze({
  LOCK_NAME: workspace.key("statesync:snapshot-sync:v1"),

  CHANNEL_NAME: workspace.key("statesync:coordination:v1"),

  MESSAGE_VERSION: 1,
});

export const COORDINATION_MESSAGE = Object.freeze({
  QUEUE_CHANGED: "queue_changed",
});
