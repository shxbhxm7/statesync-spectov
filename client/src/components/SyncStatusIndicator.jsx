import { getSessionPresentation } from "../sync/syncPresentation.js";
import { SYNC_STATUS } from "../storage/syncStatus.js";

export default function SyncStatusIndicator({ status }) {
  const presentation = getSessionPresentation(status);

  return (
    <span
      className={`sync-status-indicator${status === SYNC_STATUS.SYNCED ? " status-glow" : ""}`}
      style={{ color: presentation.color }}
    >
      <span className="sync-status-dot" aria-hidden="true" />

      {presentation.label}
    </span>
  );
}
