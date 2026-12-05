import { SYNC_STATUS } from "../storage/syncStatus.js";
import { ENGINE_STATUS } from "./syncEngineConfig.js";

// Centralized status colours for the dark theme.
const STATUS_COLORS = Object.freeze({
  SUCCESS: "#4ade80",
  PENDING: "#fbbf24",
  ACTIVE: "#60a5fa",
  RETRY: "#fb923c",
  ERROR: "#f87171",
  CONFLICT: "#c084fc",
  NEUTRAL: "#a3a3a3",
});

const UNKNOWN_STATUS = Object.freeze({
  label: "Unknown",
  color: STATUS_COLORS.NEUTRAL,
  retryable: false,
});

export const SESSION_PRESENTATION = Object.freeze({
  [SYNC_STATUS.PENDING]: {
    label: "Pending synchronization",
    color: STATUS_COLORS.PENDING,
    retryable: true,
  },

  [SYNC_STATUS.SYNCED]: {
    label: "Synchronized",
    color: STATUS_COLORS.SUCCESS,
    retryable: false,
  },

  [SYNC_STATUS.RETRY_WAIT]: {
    label: "Automatic retry scheduled",
    color: STATUS_COLORS.RETRY,
    retryable: true,
  },

  [SYNC_STATUS.FAILED]: {
    label: "Synchronization failed",
    color: STATUS_COLORS.ERROR,
    retryable: true,
  },

  [SYNC_STATUS.CONFLICT]: {
    label: "Conflict detected",
    color: STATUS_COLORS.CONFLICT,
    retryable: false,
  },
});

const ENGINE_PRESENTATION = Object.freeze({
  [ENGINE_STATUS.STOPPED]: {
    label: "Synchronization stopped",
    color: STATUS_COLORS.NEUTRAL,
  },

  [ENGINE_STATUS.IDLE]: {
    label: "Synchronization ready",
    color: STATUS_COLORS.SUCCESS,
  },

  [ENGINE_STATUS.SYNCING]: {
    label: "Synchronizing...",
    color: STATUS_COLORS.ACTIVE,
  },

  [ENGINE_STATUS.ACQUIRING_LOCK]: {
    label: "Waiting for synchronization lock",
    color: STATUS_COLORS.ACTIVE,
  },

  [ENGINE_STATUS.OFFLINE]: {
    label: "Offline",
    color: STATUS_COLORS.PENDING,
  },

  [ENGINE_STATUS.WAITING]: {
    label: "Waiting for retry",
    color: STATUS_COLORS.RETRY,
  },

  [ENGINE_STATUS.ERROR]: {
    label: "Synchronization engine error",
    color: STATUS_COLORS.ERROR,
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
    return "\u2014";
  }

  return new Date(timestamp).toLocaleString();
}
