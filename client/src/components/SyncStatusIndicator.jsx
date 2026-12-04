import { getSessionPresentation } from "../sync/syncPresentation.js";

export default function SyncStatusIndicator({ status }) {
  const presentation = getSessionPresentation(status);

  return (
    <span
      className="sync-status-indicator"
      style={{ color: presentation.color }}
    >
      <span className="sync-status-dot" aria-hidden="true" />

      {presentation.label}
    </span>
  );
}
