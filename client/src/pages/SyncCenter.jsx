import { useState } from "react";

import { useSyncState, useSyncQueue } from "../hooks/useSync.js";

import { useSyncSessions } from "../hooks/useSyncSessions.js";

import { useSyncCommands } from "../hooks/useSyncCommands.js";

import {
  getEnginePresentation,
  getNetworkPresentation,
  formatSyncTimestamp,
} from "../sync/syncPresentation.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";

import { SYNC_STATUS } from "../storage/syncStatus.js";

import SyncSessionRow from "../components/SyncSessionRow.jsx";

import "../styles/syncCenter.css";

const FILTERS = [
  { value: "all", label: "All sessions" },
  { value: SYNC_STATUS.PENDING, label: "Pending" },
  { value: SYNC_STATUS.SYNCED, label: "Synchronized" },
  { value: SYNC_STATUS.RETRY_WAIT, label: "Retry waiting" },
  { value: SYNC_STATUS.FAILED, label: "Failed" },
  { value: SYNC_STATUS.CONFLICT, label: "Conflicts" },
];

function getSessionKey(session) {
  return JSON.stringify([session.deviceId, session.dashboardId]);
}

export default function SyncCenter() {
  const engine = useSyncState();

  const { summary, loading: queueLoading, error: queueError } = useSyncQueue();

  const { sessions, loading, error } = useSyncSessions();

  const { retrySession, synchronizeNow } = useSyncCommands();

  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");

  const presentation = getEnginePresentation(engine.status);

  const visibleSessions = sessions.filter(
    (session) => filter === "all" || session.syncStatus === filter,
  );

  const metrics = [
    { label: "Total sessions", value: summary.total },
    { label: "Synchronized", value: summary.synced },
    { label: "Outstanding", value: summary.outstanding },
    { label: "Failed", value: summary.failed },
    { label: "Conflicts", value: summary.conflict },
  ];

  async function runAction(key, action) {
    if (busy !== null) {
      return;
    }

    setBusy(key);
    setActionError("");

    try {
      await action();
    } catch (cause) {
      setActionError(cause?.message ?? "Synchronization action failed");
    } finally {
      setBusy(null);
    }
  }

  function handleRetry(session) {
    return runAction(getSessionKey(session), async () => {
      const updated = await retrySession(session);

      if (!updated) {
        setActionError("Session changed or is no longer retryable.");
      }
    });
  }

  return (
    <main className="sync-center">
      <header className="sync-center-header">
        <div>
          <h1>Synchronization Center</h1>

          <p className="sync-muted">
            Monitor and manage your working sessions.
          </p>
        </div>

        <button
          type="button"
          className="sync-button sync-button-primary"
          disabled={busy !== null || engine.online !== true || !engine.running}
          onClick={() => runAction("all", synchronizeNow)}
        >
          {busy === "all" ? "Synchronizing..." : "Synchronize now"}
        </button>
      </header>

      <section className="sync-engine-panel">
        <div
          className={`sync-status-indicator${engine.status === ENGINE_STATUS.IDLE || engine.status === ENGINE_STATUS.SYNCING ? " status-glow" : ""}`}
          style={{ color: presentation.color }}
          role="status"
        >
          <span className="sync-status-dot" aria-hidden="true" />

          {presentation.label}
        </div>

        <p className={`sync-muted${engine.online === true ? " status-glow" : ""}`} style={{ color: getNetworkPresentation(engine.online).color }}>
          Network:{" "}
          {engine.online === null ? "Checking..." : engine.online ? "Online" : "Offline"}
        </p>

        <p className="sync-muted">
          Last successful upload in this run:{" "}
          {formatSyncTimestamp(engine.lastSyncAt)}
        </p>

        {engine.nextRetryAt && (
          <p className="sync-muted">
            Next engine wake: {formatSyncTimestamp(engine.nextRetryAt)}
          </p>
        )}

        {engine.lastError?.message && (
          <p className="sync-error">{engine.lastError.message}</p>
        )}
      </section>

      <section className="sync-metrics" aria-label="Synchronization statistics">
        {metrics.map((metric) => (
          <div className="sync-metric" key={metric.label}>
            <span className="sync-muted">{metric.label}</span>

            <strong>{queueLoading || queueError ? "—" : metric.value}</strong>
          </div>
        ))}
      </section>

      {queueError && (
        <p className="sync-error" role="alert">
          {queueError}
        </p>
      )}

      {actionError && (
        <p className="sync-error" role="alert">
          {actionError}
        </p>
      )}

      <section className="sync-session-section">
        <div className="sync-session-header">
          <h2>Working sessions</h2>

          <select
            className="sync-filter"
            aria-label="Filter synchronization sessions"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {loading && <p className="sync-muted">Loading sessions...</p>}

        {error && (
          <p className="sync-error" role="alert">
            {error}
          </p>
        )}

        {!loading && !error && visibleSessions.length === 0 && (
          <div className="sync-empty">No sessions match this filter.</div>
        )}

        <div className="sync-session-list">
          {visibleSessions.map((session) => (
            <SyncSessionRow
              key={getSessionKey(session)}
              session={session}
              busy={busy !== null}
              onRetry={handleRetry}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
