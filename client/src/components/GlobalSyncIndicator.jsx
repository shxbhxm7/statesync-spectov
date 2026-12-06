import { useSyncState, useSyncQueue } from "../hooks/useSync.js";

import { getEnginePresentation, getNetworkPresentation } from "../sync/syncPresentation.js";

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
      <div className="sync-status-indicator" style={{ color: network.color }}>
        <span className="sync-status-dot" aria-hidden="true" />

        {network.label}
      </div>

      <span className="sync-muted">{presentation.label}</span>

      <span className="sync-muted">{queueLabel}</span>
    </div>
  );
}
