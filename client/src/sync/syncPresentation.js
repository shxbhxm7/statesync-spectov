import { CAPTURE_STATUS } from "../state/captureStatus.js";
import { SYNC_STATUS } from "../storage/syncStatus.js";
import { ENGINE_STATUS } from "./syncEngineConfig.js";

// Theme-aware presentation colours; labels and retry policy are unchanged.
const STATUS_COLORS = Object.freeze({
  SUCCESS: "var(--status-success, #4ade80)",
  PENDING: "var(--status-pending, #fbbf24)",
  ACTIVE: "var(--status-active, #60a5fa)",
  RETRY: "var(--status-retry, #fb923c)",
  ERROR: "var(--status-error, #f87171)",
  CONFLICT: "var(--status-conflict, #c084fc)",
  NEUTRAL: "var(--status-neutral, #a3a3a3)",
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

const CAPTURE_PRESENTATION = {
  [CAPTURE_STATUS.IDLE]: {
    label: "Preparing state capture",
    color: STATUS_COLORS.NEUTRAL,
  },

  [CAPTURE_STATUS.LOCAL_SAVING]: {
    label: "Saving locally...",
    color: STATUS_COLORS.PENDING,
  },

  [CAPTURE_STATUS.PENDING]: {
    label: "Saved locally · Pending sync",
    color: STATUS_COLORS.PENDING,
  },

  [CAPTURE_STATUS.SYNCING]: {
    label: "Synchronizing state...",
    color: STATUS_COLORS.ACTIVE,
  },

  [CAPTURE_STATUS.SYNCED]: {
    label: "Working state synchronized",
    color: STATUS_COLORS.SUCCESS,
  },

  [CAPTURE_STATUS.OFFLINE]: {
    label: "Offline · Saved locally",
    color: STATUS_COLORS.PENDING,
  },

  [CAPTURE_STATUS.RETRY_WAIT]: {
    label: "Saved locally · Automatic retry scheduled",
    color: STATUS_COLORS.PENDING,
    retryable: true,
  },

  [CAPTURE_STATUS.FAILED]: {
    label: "Synchronization failed · Saved locally",
    color: STATUS_COLORS.ERROR,
    retryable: true,
  },

  [CAPTURE_STATUS.CONFLICT]: {
    label: "Synchronization conflict",
    color: STATUS_COLORS.CONFLICT,
  },

  [CAPTURE_STATUS.LOCAL_ERROR]: {
    label: "Local storage failed",
    color: STATUS_COLORS.ERROR,
    retryable: true,
  },

  [CAPTURE_STATUS.OBSERVATION_ERROR]: {
    label: "Unable to confirm synchronization status",
    color: STATUS_COLORS.ERROR,
  },
};

export function getCapturePresentation(status) {
  return Object.hasOwn(CAPTURE_PRESENTATION, status) ? CAPTURE_PRESENTATION[status] : UNKNOWN_STATUS;
}

export function getNetworkPresentation(online) {
  return online === true ? { label: "Online", color: STATUS_COLORS.SUCCESS } : online === false ? { label: "Offline", color: STATUS_COLORS.PENDING } : { label: "Checking connection", color: STATUS_COLORS.NEUTRAL };
}
