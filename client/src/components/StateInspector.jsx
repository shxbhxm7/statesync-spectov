import { WORKFLOW_STEPS } from "@statesync/shared/snapshotSchema.js";
import { useSyncState, useSyncQueue } from "../hooks/useSync.js";
import { getCapturePresentation, getNetworkPresentation, formatSyncTimestamp } from "../sync/syncPresentation.js";
import { CAPTURE_STATUS } from "../state/captureStatus.js";
import "../styles/state-inspector.css";

export default function StateInspector({ capture }) {
  const { online } = useSyncState();
  const { summary, loading, error } = useSyncQueue();
  const record = capture.persistedRecord;
  const snapshot = record?.snapshot?.state;
  const status = getCapturePresentation(capture.status);
  const network = getNetworkPresentation(online);
  const fields = snapshot ? [
    ["Workflow stage", WORKFLOW_STEPS[snapshot.workflow.step]],
    ["Unsaved dashboard changes", snapshot.document.unsavedChanges],
    ["Selected widget", snapshot.document.widgets.find(widget => widget.id === snapshot.ui.selectedWidgetId)?.title || (snapshot.ui.selectedWidgetId ? "Selected" : "None")],
    ["Scroll position", `${Math.round(snapshot.ui.scrollPosition)} px`],
    ["Temporary calculations", Object.keys(snapshot.temporary.calculations).length],
    ["Unfinished actions", Object.keys(snapshot.temporary.unfinishedActions).length],
  ] : [];
  return (
    <details className="state-inspector">
      <summary>State continuity inspector <span className={capture.status === CAPTURE_STATUS.SYNCED || capture.status === CAPTURE_STATUS.SYNCING ? "status-glow" : undefined} style={{ color: status.color }}>{status.label}</span></summary>
      <p>Read-only view of the current durable working snapshot. Saving a dashboard is separate from capturing its working state.</p>
      <dl>
        <div><dt>Local revision</dt><dd>{record?.revision ?? "Not confirmed"}</dd></div>
        <div><dt>Outstanding local sessions</dt><dd>{error || loading ? "Unavailable" : summary.outstanding}</dd></div>
        <div><dt>Network</dt><dd className={online === true ? "status-glow" : undefined} style={{ color: network.color }}>{network.label}</dd></div>
        <div><dt>Captured locally</dt><dd>{formatSyncTimestamp(record?.updatedAt)}</dd></div>
        <div><dt>Last synchronized</dt><dd>{formatSyncTimestamp(record?.syncedAt)}</dd></div>
        {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {!snapshot && <p>Waiting for a confirmed snapshot of the current working state.</p>}
    </details>
  );
}
