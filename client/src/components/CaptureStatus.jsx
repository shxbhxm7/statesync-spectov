const STATUS_LABELS = {
  idle: "Preparing state capture",
  "local-saving": "Saving locally...",
  pending: "Waiting to synchronize",
  syncing: "Synchronizing state...",
  synced: "Working state synchronized",
  offline: "Offline · Saved locally",
  error: "Synchronization failed",
  "local-error": "Local storage failed",
};

export default function CaptureStatus({ status, error, onRetry }) {
  const canRetry = status === "error";

  return (
    <div className={`capture-status capture-${status}`}>
      <span className="status-dot" />

      <span role="status" title={error || undefined}>
        {STATUS_LABELS[status] ?? STATUS_LABELS.idle}
      </span>

      {canRetry && (
        <button
          type="button"
          className="capture-retry"
          onClick={onRetry}
          title={error}
        >
          Retry
        </button>
      )}
    </div>
  );
}
