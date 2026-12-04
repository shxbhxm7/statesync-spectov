import { CAPTURE_STATUS } from "../state/captureStatus.js";

const STATUS_CONFIG = {
  [CAPTURE_STATUS.IDLE]: {
    label: "Preparing state capture",
    color: "#64748b",
  },

  [CAPTURE_STATUS.LOCAL_SAVING]: {
    label: "Saving locally...",
    color: "#d97706",
  },

  [CAPTURE_STATUS.PENDING]: {
    label: "Saved locally · Pending sync",
    color: "#d97706",
  },

  [CAPTURE_STATUS.SYNCING]: {
    label: "Synchronizing state...",
    color: "#6366f1",
  },

  [CAPTURE_STATUS.SYNCED]: {
    label: "Working state synchronized",
    color: "#16a34a",
  },

  [CAPTURE_STATUS.OFFLINE]: {
    label: "Offline · Saved locally",
    color: "#d97706",
  },

  [CAPTURE_STATUS.RETRY_WAIT]: {
    label: "Saved locally · Automatic retry scheduled",
    color: "#d97706",
    retryable: true,
  },

  [CAPTURE_STATUS.FAILED]: {
    label: "Synchronization failed · Saved locally",
    color: "#dc2626",
    retryable: true,
  },

  [CAPTURE_STATUS.CONFLICT]: {
    label: "Synchronization conflict",
    color: "#9333ea",
  },

  [CAPTURE_STATUS.LOCAL_ERROR]: {
    label: "Local storage failed",
    color: "#dc2626",
    retryable: true,
  },

  [CAPTURE_STATUS.OBSERVATION_ERROR]: {
    label: "Unable to confirm synchronization status",
    color: "#dc2626",
  },
};

export default function CaptureStatus({ status, error, onRetry }) {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG[CAPTURE_STATUS.IDLE];

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "8px",
        fontSize: "12px",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: "7px",
          height: "7px",
          borderRadius: "50%",
          backgroundColor: config.color,
          flexShrink: 0,
        }}
      />

      <span title={error || undefined}>{config.label}</span>

      {config.retryable && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            background: "transparent",
            border: "1px solid currentColor",
            borderRadius: "4px",
            color: config.color,
            cursor: "pointer",
            fontSize: "11px",
            padding: "3px 8px",
          }}
        >
          Retry
        </button>
      )}
    </div>
  );
}
