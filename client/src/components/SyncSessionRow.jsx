import SyncStatusIndicator from "./SyncStatusIndicator.jsx";

import {
  canRetrySession,
  formatSyncTimestamp,
} from "../sync/syncPresentation.js";

export default function SyncSessionRow({ session, busy, onRetry }) {
  return (
    <article className="sync-session">
      <div className="sync-session-main">
        <h3>{session.title || "Untitled Dashboard"}</h3>

        <p className="sync-muted">
          {session.deviceName} · Revision {session.revision}
        </p>

        <SyncStatusIndicator status={session.syncStatus} />

        <div className="sync-session-meta">
          <span>Updated: {formatSyncTimestamp(session.updatedAt)}</span>

          <span>
            Last synchronized: {formatSyncTimestamp(session.syncedAt)}
          </span>

          {session.attemptCount > 0 && (
            <span>Failed attempts: {session.attemptCount}</span>
          )}

          {session.nextRetryAt > 0 && (
            <span>Next retry: {formatSyncTimestamp(session.nextRetryAt)}</span>
          )}
        </div>

        {session.lastError?.message && (
          <p className="sync-error">{session.lastError.message}</p>
        )}
      </div>

      {canRetrySession(session.syncStatus) && (
        <button
          type="button"
          className="sync-button"
          disabled={busy}
          onClick={() => onRetry(session)}
        >
          {busy ? "Please wait..." : "Retry"}
        </button>
      )}
    </article>
  );
}
