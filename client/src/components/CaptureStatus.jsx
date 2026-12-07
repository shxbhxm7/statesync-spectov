import { getCapturePresentation } from "../sync/syncPresentation.js";
import { CAPTURE_STATUS } from "../state/captureStatus.js";

export default function CaptureStatus({ status, error, onRetry }) {
  const config = getCapturePresentation(status);
  const isActive = status === CAPTURE_STATUS.SYNCED || status === CAPTURE_STATUS.SYNCING;

  return (
    <div
      className={`capture-status${isActive ? " status-glow" : status === CAPTURE_STATUS.OFFLINE ? " status-offline" : ""}`}
      data-capture-status={status}
      role="status"
      aria-live="polite"
      style={{ "--capture-status-color": config.color }}
    >
      <span className="capture-status-dot" aria-hidden="true" />
      <span className="capture-status-label" title={error || undefined}>
        {config.label}
      </span>
      {config.retryable && onRetry && (
        <button type="button" onClick={onRetry} className="capture-status-retry">
          Retry
        </button>
      )}
    </div>
  );
}
