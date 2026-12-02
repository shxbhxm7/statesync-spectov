const STATUS_LABELS = {
  idle: "Preparing state capture",
  pending: "Changes pending",
  syncing: "Capturing state...",
  synced: "Working state captured",
  error: "State capture failed",
};

export default function CaptureStatus({ status, error, onRetry }) {
  return (
    <div className={`capture-status capture-${status}`}>
      <span className="status-dot" />

      <span role="status">{STATUS_LABELS[status] ?? STATUS_LABELS.idle}</span>

      {status === "error" && (
        <button className="capture-retry" title={error} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
