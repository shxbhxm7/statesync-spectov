export const COORDINATION_CONFIG = Object.freeze({
  LOCK_NAME: "statesync:snapshot-sync:v1",

  CHANNEL_NAME: "statesync:coordination:v1",

  MESSAGE_VERSION: 1,
});

export const COORDINATION_MESSAGE = Object.freeze({
  QUEUE_CHANGED: "queue_changed",
});
