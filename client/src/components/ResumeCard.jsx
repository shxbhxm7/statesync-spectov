import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StepBar from "./StepBar.jsx";

const steps = ["Data", "Widgets", "Configure", "Publish"];

export default function ResumeCard({ snapshot }) {
  const navigate = useNavigate();
  const [showDetails, setShowDetails] = useState(false);

  if (!snapshot) {
    return null;
  }

  const {
    dashboardId,
    title,
    deviceName,
    step,
    selectedWidget,
    scrollPosition,
    unsavedChanges,
    lastActive,
  } = snapshot;

  function handleResume() {
    navigate(`/editor/${dashboardId}`, {
      state: { snapshot },
    });
  }

  return (
    <section className="resume-card">
      <div className="resume-content">
        <p className="resume-label">Resume where you left off</p>

        <h1 className="resume-title">{title}</h1>

        <p className="resume-description">
          You were editing this on {deviceName}, at step {step + 1} of 4 (
          {steps[step]}), with {unsavedChanges} unsaved changes.
        </p>

        <StepBar currentStep={step} />

        <div className="resume-actions">
          <button className="resume-button" onClick={handleResume}>
            Resume
          </button>

          <button
            className="capture-button"
            aria-expanded={showDetails}
            onClick={() => setShowDetails(!showDetails)}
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
          <div className="captured-row">
            <dt>Selected</dt>
            <dd>{selectedWidget}</dd>
          </div>

          <div className="captured-row">
            <dt>Scroll position</dt>
            <dd>{scrollPosition}</dd>
          </div>

          <div className="captured-row">
            <dt>Unsaved changes</dt>
            <dd>{unsavedChanges}</dd>
          </div>

          <div className="captured-row">
            <dt>Last active</dt>
            <dd>{lastActive}</dd>
          </div>
        </dl>
      </aside>
    </section>
  );
}
