import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { WORKFLOW_STEPS } from "@statesync/shared/snapshotSchema.js";
import {
  listRemoteSessions,
  restoreRemoteSession,
} from "../services/remoteSessionService.js";
import { useSyncActions, useSyncState } from "../hooks/useSync.js";
import { getDeviceId, getDeviceName } from "../state/deviceId.js";
import { formatSyncTimestamp } from "../sync/syncPresentation.js";
import "../styles/syncCenter.css";

export default function Devices() {
  const navigate = useNavigate();
  const { online } = useSyncState();
  const { notifyQueueChanged } = useSyncActions();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const restoring = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (online !== true) {
      return;
    }

    const controller = new AbortController();

    async function loadSessions() {
      await Promise.resolve();

      if (controller.signal.aborted) {
        return;
      }

      setLoading(true);
      setError("");

      try {
        const result = await listRemoteSessions({
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setSessions(result);
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          setSessions([]);
          setError(cause.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadSessions();

    return () => controller.abort();
  }, [online, refresh]);

  async function resume(session) {
    if (restoring.current || online !== true) return;
    restoring.current = true;
    setBusy(true);
    setError("");
    try {
      const record = await restoreRemoteSession(session);
      notifyQueueChanged();
      if (mounted.current) navigate(`/editor/${record.dashboardId}`);
    } catch (cause) {
      if (mounted.current) setError(cause.message);
    } finally {
      restoring.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className="sync-center">
      <header className="sync-center-header">
        <div>
          <h1>Cross-device recovery</h1>
          <p className="sync-muted">
            Continue working from a synchronized session on another device.
          </p>
        </div>
        <button
          className="sync-button"
          type="button"
          disabled={loading || busy || online !== true}
          onClick={() => setRefresh((value) => value + 1)}
        >
          Refresh sessions
        </button>
      </header>
      <div className="sync-engine-panel">
        <h2>This device: {getDeviceName()}</h2>
        <p className="sync-muted">Device ID: {getDeviceId()}</p>
        <p className="sync-muted">
          Remote recovery uses the last uploaded state. Existing local sessions
          are never replaced here.
        </p>
      </div>
      <section className="sync-session-section" style={{ marginTop: 24 }}>
        <h2>Sessions from other devices</h2>
        {error && (
          <p role="alert" className="sync-error">
            {error}
          </p>
        )}
        {online !== true ? (
          <p className="sync-empty">
            Connect to the network to discover remote sessions. Local recovery
            remains available on Home.
          </p>
        ) : loading ? (
          <p>Loading remote sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="sync-empty">No compatible remote sessions found.</p>
        ) : (
          <div className="sync-session-list">
            {sessions.map((session) => {
              const { snapshot, revision, updatedAt, dashboardVersion } =
                session;
              const { document, workflow, deviceName, ui } = snapshot.state;
              return (
                <article
                  className="sync-session"
                  key={JSON.stringify([
                    snapshot.deviceId,
                    snapshot.dashboardId,
                  ])}
                >
                  <div className="sync-session-main">
                    <h3>{document.title || "Untitled dashboard"}</h3>
                    <p className="sync-muted">
                      {deviceName} · {snapshot.deviceId} · Revision {revision}
                    </p>
                    <p>
                      {WORKFLOW_STEPS[workflow.step]} ·{" "}
                      {document.unsavedChanges} unsaved changes ·{" "}
                      {document.widgets.length} widgets
                    </p>
                    <p className="sync-muted">
                      Scroll: {Math.round(ui.scrollPosition)} px · Uploaded:{" "}
                      {formatSyncTimestamp(Date.parse(updatedAt))}
                    </p>
                    {dashboardVersion !== document.baseVersion && (
                      <p className="sync-error">
                        Saved dashboard version differs from this session.
                        Saving may require conflict resolution.
                      </p>
                    )}
                  </div>
                  <button
                    className="sync-button sync-button-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => resume(session)}
                  >
                    Resume on this device
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
