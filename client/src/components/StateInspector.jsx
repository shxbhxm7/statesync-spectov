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
  // Keep all fields mounted while the current capture is being persisted.
  // Never present a previous snapshot as the current confirmed state.
  const fields = [
    ["Workflow stage", snapshot ? WORKFLOW_STEPS[snapshot.workflow.step] : null],
    ["Unsaved dashboard changes", snapshot?.document.unsavedChanges],
    ["Selected widget", snapshot ? (snapshot.document.widgets.find(widget => widget.id === snapshot.ui.selectedWidgetId)?.title || (snapshot.ui.selectedWidgetId ? "Selected" : "None")) : null],
    ["Scroll position", snapshot ? `${Math.round(snapshot.ui.scrollPosition)} px` : null],
    ["Temporary calculations", snapshot ? Object.keys(snapshot.temporary.calculations).length : null],
    ["Unfinished actions", snapshot ? Object.keys(snapshot.temporary.unfinishedActions).length : null],
  ];
  return (
    <details className="state-inspector">
      <summary>State continuity inspector <span data-capture-status={capture.status} className={capture.status === CAPTURE_STATUS.OFFLINE ? "status-offline" : capture.status === CAPTURE_STATUS.SYNCED || capture.status === CAPTURE_STATUS.SYNCING ? "status-glow" : undefined} style={{ color: status.color }}>{status.label}</span></summary>
      <p>Read-only view of the current durable working snapshot. Unconfirmed values are shown as dashes. Saving a dashboard is separate from capturing its working state.</p>
      <dl>
        <div><dt>Local revision</dt><dd>{record?.revision ?? "—"}</dd></div>
        <div><dt>Outstanding local sessions</dt><dd>{error || loading ? "Unavailable" : summary.outstanding}</dd></div>
        <div><dt>Network</dt><dd className={online === true ? "status-glow" : undefined} style={{ color: network.color }}>{network.label}</dd></div>
        <div><dt>Captured locally</dt><dd>{formatSyncTimestamp(record?.updatedAt)}</dd></div>
        <div><dt>Last synchronized</dt><dd>{formatSyncTimestamp(record?.syncedAt)}</dd></div>
        {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>)}
      </dl>
    </details>
  );
}
