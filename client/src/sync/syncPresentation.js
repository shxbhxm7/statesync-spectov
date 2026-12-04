import { SYNC_STATUS } from "../storage/syncStatus.js";

import { ENGINE_STATUS } from "./syncEngineConfig.js";

const UNKNOWN_STATUS = Object.freeze({
  label: "Unknown",
  color: "#64748b",
  retryable: false,
});

export const SESSION_PRESENTATION = Object.freeze({
  [SYNC_STATUS.PENDING]: {
    label: "Pending synchronization",
    color: "#d97706",
    retryable: true,
  },

  [SYNC_STATUS.SYNCED]: {
    label: "Synchronized",
    color: "#16a34a",
    retryable: false,
  },

  [SYNC_STATUS.RETRY_WAIT]: {
    label: "Automatic retry scheduled",
    color: "#d97706",
    retryable: true,
  },

  [SYNC_STATUS.FAILED]: {
    label: "Synchronization failed",
    color: "#dc2626",
    retryable: true,
  },

  [SYNC_STATUS.CONFLICT]: {
    label: "Conflict detected",
    color: "#9333ea",
    retryable: false,
  },
});

const ENGINE_PRESENTATION = Object.freeze({
  [ENGINE_STATUS.STOPPED]: {
    label: "Synchronization stopped",
    color: "#64748b",
  },

  [ENGINE_STATUS.IDLE]: {
    label: "Synchronization ready",
    color: "#16a34a",
  },

  [ENGINE_STATUS.SYNCING]: {
    label: "Synchronizing...",
    color: "#6366f1",
  },

  [ENGINE_STATUS.ACQUIRING_LOCK]: {
    label: "Waiting for synchronization lock",
    color: "#6366f1",
  },

  [ENGINE_STATUS.OFFLINE]: {
    label: "Offline",
    color: "#d97706",
  },

  [ENGINE_STATUS.WAITING]: {
    label: "Waiting for retry",
    color: "#d97706",
  },

  [ENGINE_STATUS.ERROR]: {
    label: "Synchronization engine error",
    color: "#dc2626",
  },
});

export function getSessionPresentation(status) {
  return SESSION_PRESENTATION[status] ?? UNKNOWN_STATUS;
}

export function getEnginePresentation(status) {
  return ENGINE_PRESENTATION[status] ?? UNKNOWN_STATUS;
}

export function canRetrySession(status) {
  return getSessionPresentation(status).retryable;
}

export function formatSyncTimestamp(timestamp) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }

  return new Date(timestamp).toLocaleString();
}
