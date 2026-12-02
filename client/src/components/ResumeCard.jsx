import { useState } from "react";
import { useNavigate } from "react-router-dom";

import StepBar from "./StepBar.jsx";

import { WORKFLOW_STEPS } from "@statesync/shared/snapshotSchema.js";

import { SYNC_STATUS } from "../storage/snapshotStorage.js";

import { formatRelativeTime } from "../utils/formatRelativeTime.js";

export default function ResumeCard({ session }) {
  const navigate = useNavigate();

  const [showDetails, setShowDetails] = useState(false);

  if (!session) {
    return (
      <section className="resume-empty">
        <h2>Resume where you left off</h2>

        <p>
          No captured sessions yet. Start editing a dashboard and StateSync will
          automatically preserve your working state.
        </p>
      </section>
    );
  }

  const { snapshot, syncStatus, updatedAt } = session;

  const { dashboardId, state } = snapshot;

  const { document, workflow, ui, deviceName } = state;

  const { title, widgets, unsavedChanges } = document;

  const { step } = workflow;

  const selectedWidget = widgets.find(
    (widget) => widget.id === ui.selectedWidgetId,
  );

  const selectedWidgetName =
    selectedWidget?.title || selectedWidget?.type || "None";

  const isSynced = syncStatus === SYNC_STATUS.SYNCED;

  const capturedDetails = [
    {
      label: "Selected",
      value: selectedWidgetName,
    },
    {
      label: "Scroll position",
      value: `${Math.round(ui.scrollPosition)} px`,
    },
    {
      label: "Widgets",
      value: widgets.length,
    },
    {
      label: "Unsaved changes",
      value: unsavedChanges,
    },
    {
      label: "Last active",
      value: formatRelativeTime(updatedAt),
    },
    {
      label: "Synchronization",
      value: isSynced ? "Synced" : "Pending",
    },
  ];

  function handleResume() {
    navigate(`/editor/${dashboardId}`);
  }

  return (
    <section className="resume-card">
      <div className="resume-content">
        <p className="resume-label">Resume where you left off</p>

        <h1 className="resume-title">{title.trim() || "Untitled dashboard"}</h1>

        <p className="resume-description">
          You were editing this on {deviceName}, at step {step + 1} of{" "}
          {WORKFLOW_STEPS.length} ({WORKFLOW_STEPS[step]}), with{" "}
          {unsavedChanges} unsaved {unsavedChanges === 1 ? "change" : "changes"}
          .
        </p>

        <StepBar currentStep={step} />

        <div className="resume-actions">
          <button
            type="button"
            className="resume-button"
            onClick={handleResume}
          >
            Resume
          </button>

          <button
            type="button"
            className="capture-button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((previous) => !previous)}
          >
            {showDetails ? "Hide captured details" : "See what was captured"}
          </button>
        </div>

        {showDetails && (
          <pre className="snapshot-details">
            {JSON.stringify(snapshot, null, 2)}
          </pre>
        )}
      </div>

      <aside className="captured-state">
        <h3>Captured state</h3>

        <dl className="captured-list">
          {capturedDetails.map(({ label, value }) => (
            <div className="captured-row" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </section>
  );
}
