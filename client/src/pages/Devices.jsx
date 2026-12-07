import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtimeSessions } from "../hooks/useRealtimeSessions.js";
import { useNavigate } from "react-router-dom";
import { WORKFLOW_STEPS } from "@statesync/shared/snapshotSchema.js";
import { listRemoteSessions, restoreRemoteSession } from "../services/remoteSessionService.js";
import { useSyncActions, useSyncState } from "../hooks/useSync.js";
import { getDeviceId, getDeviceName } from "../state/deviceId.js";
import { formatRelativeTime } from "../utils/formatRelativeTime.js";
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
  const refreshSessions = useCallback(() => setRefresh(value => value + 1), []);
  const { connected, deviceIds } = useRealtimeSessions(online, refreshSessions);
  const [busy, setBusy] = useState(false);
  const restoring = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (online !== true) return;
    const controller = new AbortController();
    async function loadSessions() {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoading(true);
      setError("");
      try {
        const result = await listRemoteSessions({ signal: controller.signal });
        if (!controller.signal.aborted) setSessions(result);
      } catch (cause) {
        if (!controller.signal.aborted) { setSessions([]); setError(cause.message); }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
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
    <section className="sync-center devices-page">
      <header className="sync-center-header">
        <div>
          <h1>Cross-device recovery</h1>
          <p className="sync-muted">Continue working from a synchronized session on another device.</p>
        </div>
        <button className="sync-button" type="button" disabled={loading || busy || online !== true} onClick={() => setRefresh(value => value + 1)}>Refresh sessions</button>
      </header>
      <div className="sync-engine-panel">
        <h2>This device: {getDeviceName()}</h2>
        <p role="status" className={`sync-muted${connected ? " status-glow" : ""}`} style={connected ? { color: "var(--status-success)" } : undefined}>{connected ? "Live updates connected" : "Live updates unavailable — manual refresh available"}</p>
        <details className="technical-details"><summary>Device details</summary><p>Device ID: {getDeviceId()}</p></details>
        <p className="sync-muted">Remote recovery uses the last uploaded state. Existing local sessions are never replaced here. Review competing versions in the recovery timeline.</p>
        <div className="device-actions"><button className="sync-button" onClick={() => navigate("/timeline")}>Open recovery timeline</button><button className="sync-button" onClick={() => navigate("/settings")}>Pair another device</button></div>
      </div>
      <section className="sync-session-section" style={{ marginTop: 24 }}>
        <h2>Sessions from other devices</h2>
        {error && <p role="alert" className="sync-error">{error}</p>}
        {online !== true ? <p className="sync-empty">Connect to the network to discover remote sessions. Local recovery remains available on Home.</p> : loading ? <p>Loading remote sessions...</p> : sessions.length === 0 ? <div className="sync-empty"><p>{error ? "Remote sessions could not be loaded." : "No compatible remote sessions found. Pair another device in Settings and synchronize its working state."}</p><button type="button" className="sync-button" onClick={() => navigate("/settings")}>Open pairing settings</button></div> : (
          <div className="sync-session-list">
            {sessions.map(session => {
              const { snapshot, revision, updatedAt, dashboardVersion } = session;
              const { document, workflow, deviceName, ui } = snapshot.state;
              return (
                <article className="sync-session" key={JSON.stringify([snapshot.deviceId, snapshot.dashboardId])}>
                  <div className="sync-session-main">
                    <h3>{document.title || "Untitled dashboard"}</h3>
                    <p className="sync-muted">{deviceName} · Revision {revision} · {connected ? (deviceIds.includes(snapshot.deviceId) ? "Recently connected" : "Not connected to Devices page") : "Presence unknown"}</p>
                    <p>{WORKFLOW_STEPS[workflow.step]} · {document.unsavedChanges} unsaved changes · {document.widgets.length} widgets</p>
                    <p className="sync-muted">Uploaded: <time dateTime={updatedAt} title={formatSyncTimestamp(Date.parse(updatedAt))}>{formatRelativeTime(updatedAt)}</time> · {formatSyncTimestamp(Date.parse(updatedAt))}</p><details className="technical-details"><summary>Technical details</summary><p>Device ID: {snapshot.deviceId} · Scroll: {Math.round(ui.scrollPosition)} px</p></details>
                    {dashboardVersion !== document.baseVersion && <p className="sync-error">Saved dashboard version differs from this session. Saving may require conflict resolution.</p>}
                  </div>
                  <button className="sync-button sync-button-primary" type="button" disabled={busy} onClick={() => resume(session)}>Resume on this device</button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
