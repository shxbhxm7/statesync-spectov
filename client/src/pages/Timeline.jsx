import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getStateHistory } from "../api.js";
import { parseRemoteSession } from "../services/remoteSessionService.js";
import { reviewRecovery, resolveRecovery } from "../services/recoveryService.js";
import { useSyncActions, useSyncState } from "../hooks/useSync.js";
import { formatSyncTimestamp } from "../sync/syncPresentation.js";
import "../styles/syncCenter.css";
import "../styles/timeline-heading.css";

export default function Timeline() {
  const navigate = useNavigate();
  const { online } = useSyncState();
  const { notifyQueueChanged } = useSyncActions();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (online !== true) return;
    const controller = new AbortController();
    getStateHistory(null, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) { setRows(result); setMore(result.length === 50); setError(""); }
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [online]);
  async function run(action) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try { await action(); } catch (cause) { setError(cause.message); }
    finally { lock.current = false; setBusy(false); }
  }
  function choose(choice) {
    return run(async () => {
      const record = await resolveRecovery(review, choice);
      notifyQueueChanged(); navigate(`/editor/${record.dashboardId}`);
    });
  }
  return <section className="sync-center timeline-page">
    <header className="timeline-heading">
      <div>
        <h1>State recovery timeline</h1>
        <p className="sync-muted">Restore an earlier working version or resolve competing sessions. Existing local work is archived before replacement.</p>
      </div>
      <button className="sync-button" disabled={busy || online !== true} onClick={() => run(async () => { const result = await getStateHistory(); setRows(result); setMore(result.length === 50); })}>Refresh history</button>
    </header>
    {error && <p role="alert" className="sync-error">{error}</p>}
    {online !== true && <p>Connect to the network to review and restore history.</p>}
    {review && <section className="sync-engine-panel">
      <h2>Choose working version</h2>
      {[ ["Local", review.local?.snapshot], ["Selected history", review.session.snapshot], ["Current server session", review.current?.snapshot] ].map(([label, snapshot]) => <div key={label}>
        <h3>{label}</h3>{snapshot ? <pre style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere"}}>{JSON.stringify(snapshot.state, null, 2)}</pre> : <p>No version</p>}
      </div>)}
      <button className="sync-button" disabled={busy || online !== true || !review.local} onClick={() => choose("local")}>Keep local version</button>{" "}
      <button className="sync-button" disabled={busy || online !== true} onClick={() => choose("selected")}>Restore selected version</button>{" "}
      <button className="sync-button" disabled={busy} onClick={() => setReview(null)}>Cancel</button>
    </section>}
    {online === true && <div className="sync-session-list">
      {rows.length === 0 && !error && <p className="sync-empty">No history loaded yet. Historical checkpoints appear after state synchronization.</p>}
      {rows.map(row => { const session = parseRemoteSession(row); return <article className="sync-session" key={row.id}>
        <div className="sync-session-main"><h3>{session?.snapshot.state.document.title || "Legacy snapshot"}</h3>
          <p>{session?.snapshot.state.deviceName || "Unknown device"} · Revision {row.revision} · {row.reason}</p><details className="technical-details"><summary>Device ID</summary><p>{row.device_id}</p></details><p>{formatSyncTimestamp(Date.parse(row.recorded_at))}</p></div>
        <button className="sync-button" disabled={busy || !session} onClick={() => run(async () => setReview(await reviewRecovery(session)))}>Review version</button>
      </article>; })}
      {more && <button className="sync-button" disabled={busy} onClick={() => run(async () => { const result = await getStateHistory(rows.at(-1).id); setRows(old => [...old, ...result]); setMore(result.length === 50); })}>Load older versions</button>}
    </div>}
  </section>;
}
