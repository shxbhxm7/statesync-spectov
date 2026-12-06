import { getCapturePresentation } from "../sync/syncPresentation.js";

export default function CaptureStatus({ status, error, onRetry }) {
  const config = getCapturePresentation(status);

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
