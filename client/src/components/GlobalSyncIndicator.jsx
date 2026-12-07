import { useSyncState, useSyncQueue } from "../hooks/useSync.js";

import { getEnginePresentation, getNetworkPresentation } from "../sync/syncPresentation.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";
import "../styles/syncCenter.css";

export default function GlobalSyncIndicator() {
  const engine = useSyncState();

  const { summary, loading, error } = useSyncQueue();

  const presentation = getEnginePresentation(engine.status);

  const network = getNetworkPresentation(engine.online);

  const queueLabel = error
    ? "Queue status unavailable"
    : loading
      ? "Checking local sessions..."
      : summary.outstanding === 0
        ? "No outstanding sessions"
        : `${summary.outstanding} outstanding ${
            summary.outstanding === 1 ? "session" : "sessions"
          }`;

  return (
    <div className="sync-sidebar-indicator" role="status">
      <div className={`sync-status-indicator${engine.online === true ? " status-glow" : ""}`} style={{ color: network.color }}>
        <span className="sync-status-dot" aria-hidden="true" />

        {network.label}
      </div>

      <span className={`sync-muted${engine.status === ENGINE_STATUS.IDLE || engine.status === ENGINE_STATUS.SYNCING ? " status-glow" : ""}`}>{presentation.label}</span>

      <span className="sync-muted">{queueLabel}</span>
    </div>
  );
}
