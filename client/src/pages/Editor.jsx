import { useEffect, useReducer, useState, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";

import {
  initialState,
  stateReducer,
  createWidget,
} from "../state/StateEngine.js";

import { updateDashboard } from "../api.js";

import { loadEditorSession } from "../services/sessionService.js";

import { useStateCapture } from "../hooks/useStateCapture.js";
import { useScrollCapture } from "../hooks/useScrollCapture.js";

import CaptureStatus from "../components/CaptureStatus.jsx";
import WidgetThumbnail from "../components/WidgetThumbnail.jsx";
import WorkingTools from "../components/WorkingTools.jsx";
import StepBar from "../components/StepBar.jsx";

import { WORKFLOW_STEPS } from "@statesync/shared/snapshotSchema.js";

const WIDGET_TYPES = [
  { type: "bar", title: "Bar chart" },
  { type: "line", title: "Line chart" },
  { type: "kpi", title: "KPI card" },
];

const LAST_STEP = WORKFLOW_STEPS.length - 1;

export default function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dashboardId = Number(id);

  const [state, dispatch] = useReducer(stateReducer, initialState);
  const restoredDashboardRef = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const [decision, setDecision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const dashboardLoaded = !loading && recovery?.dashboardId !== dashboardId && state.dashboardId === dashboardId;

  const capture = useStateCapture(state, dashboardLoaded);

  useScrollCapture(dispatch, dashboardLoaded);

  const isBusy = saving || leaving;

  const canSave =
    !isBusy && state.unsavedChanges > 0 && Boolean(state.title.trim());

  // Load dashboard from PostgreSQL
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setError("");
      setMessage("");
      setRecovery(null);

      try {
        const action = await loadEditorSession(dashboardId, {
          choice: decision?.dashboardId === dashboardId ? decision.choice : undefined,
          signal: controller.signal,
        });

        if (!cancelled) {
          if (action.type === "CHOOSE_REMOTE") {
            setRecovery({ dashboardId, sessions: action.payload });
          } else {
            dispatch(action);
          }
        }
      } catch (err) {
        if (!cancelled) {
          dispatch({ type: "RESET_STATE" });
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [dashboardId, decision]);

  useEffect(() => {
    if (!dashboardLoaded) {
      restoredDashboardRef.current = null;
      return;
    }

    if (restoredDashboardRef.current === dashboardId) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      window.scrollTo({
        top: state.scrollPosition,
        behavior: "instant",
      });

      restoredDashboardRef.current = dashboardId;
    });

    return () => cancelAnimationFrame(frame);
  }, [dashboardLoaded, dashboardId, state.scrollPosition]);

  // Centralized editor state updates
  function updateEditor(type, payload) {
    dispatch({ type, payload });
    setMessage("");
  }

  function handleAddWidget(type, title) {
    updateEditor("ADD_WIDGET", createWidget(type, title));
  }

  function handleRemoveWidget(widgetId) {
    updateEditor("REMOVE_WIDGET", widgetId);
  }

  function handleSelectWidget(widgetId) {
    dispatch({
      type: "SELECT_WIDGET",
      payload: widgetId,
    });
  }

  function handleStepChange(direction) {
    dispatch({
      type: "SET_STEP",
      payload: state.step + direction,
    });
  }

  // Retry failed working-state capture
  async function handleRetryCapture() {
    try {
      await capture.retry();
    } catch (error) {
      console.error("Unable to retry state capture", error);

      window.alert(error?.message ?? "Unable to retry state capture");
    }
  }

  // Flush pending working state before navigation
  async function handleBackToHome() {
    if (leaving) {
      return;
    }

    setLeaving(true);

    try {
      // Ensure scheduled local writes are durable.
      await capture.flush();

      navigate("/");
    } catch (error) {
      console.error("Unable to persist working state", error);

      const shouldLeave = window.confirm(
        "Local state persistence could not be confirmed. " +
          "Leaving now may lose recent changes. Leave anyway?",
      );

      if (shouldLeave) {
        navigate("/");
      }
    } finally {
      setLeaving(false);
    }
  }

  // Explicit dashboard save
  async function handleSave() {
    if (!canSave) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const dashboard = await updateDashboard(id, {
        title: state.title,
        widgets: state.widgets,
        baseVersion: state.baseVersion,
      });

      dispatch({
        type: "MARK_SAVED",
        payload: {
          version: dashboard.version,
        },
      });

      setMessage("Dashboard saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Loading state
  if (loading) {
    return <div className="empty-state">Loading dashboard...</div>;
  }

  if (recovery?.dashboardId === dashboardId) {
    return (
      <section className="editor-page">
        <h1>Continue where you left off</h1>
        <p>Choose a working session from another device, or open the saved dashboard.</p>
        {recovery.sessions.map(session => (
          <article key={session.snapshot.snapshotId} className="resume-card">
            <h2>{session.snapshot.state.document.title}</h2>
            <p>{session.snapshot.state.deviceName} · {session.snapshot.state.document.unsavedChanges} unsaved changes</p>
            <p>Last synchronized: {new Date(session.updatedAt).toLocaleString()}</p>
            {session.dashboardVersion !== session.snapshot.state.document.baseVersion && <p>Saved dashboard version differs. Review before saving.</p>}
            <button type="button" onClick={() => setDecision({ dashboardId, choice: { session } })}>Resume working session</button>
          </article>
        ))}
        <button type="button" onClick={() => setDecision({ dashboardId, choice: { saved: true } })}>Open saved dashboard instead</button>
      </section>
    );
  }

  // Dashboard not found
  if (!dashboardLoaded) {
    return (
      <div className="error-message" role="alert">
        {error || "Dashboard not found."}

        <p>
          <Link to="/">Return to home</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="editor-page">
      <button
        type="button"
        className="back-link"
        onClick={handleBackToHome}
        disabled={isBusy}
      >
        {leaving ? "Capturing state..." : "← Back to home"}
      </button>

      {/* Editor header */}
      <header className="editor-header">
        <div className="editor-heading">
          <input
            className="editor-title-input"
            aria-label="Dashboard title"
            value={state.title}
            maxLength={120}
            disabled={isBusy}
            onChange={(event) => updateEditor("SET_TITLE", event.target.value)}
          />

          <p className="editor-meta">
            Version {state.baseVersion}
            {" · "}
            {state.unsavedChanges > 0
              ? `${state.unsavedChanges} unsaved changes`
              : "No unsaved dashboard changes"}
          </p>
        </div>

        <div className="editor-header-actions">
          <CaptureStatus
            status={capture.status}
            error={capture.error}
            onRetry={handleRetryCapture}
          />

          <button
            type="button"
            className="primary-button"
            onClick={handleSave}
            disabled={!canSave}
          >
            {saving ? "Saving..." : "Save dashboard"}
          </button>
        </div>
      </header>

      {/* Feedback messages */}
      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="success-message" role="status">
          {message}
        </div>
      )}

      {/* Workflow navigation */}
      <div className="editor-workflow">
        <StepBar currentStep={state.step} />

        <div className="workflow-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={state.step === 0 || isBusy}
            onClick={() => handleStepChange(-1)}
          >
            Previous
          </button>

          <button
            type="button"
            className="secondary-button"
            disabled={state.step === LAST_STEP || isBusy}
            onClick={() => handleStepChange(1)}
          >
            Next
          </button>
        </div>
      </div>

      <WorkingTools state={state} dispatch={dispatch} disabled={isBusy} />

      <div className="editor-layout">
        {/* Widget toolbar */}
        <aside className="widget-toolbar">
          <h3>Add widgets</h3>

          {WIDGET_TYPES.map(({ type, title }) => (
            <button
              key={type}
              type="button"
              disabled={isBusy}
              onClick={() => handleAddWidget(type, title)}
            >
              <WidgetThumbnail type={type} />
              <span className="widget-add-label">{title}<span aria-hidden="true">+</span></span>
            </button>
          ))}

          <p className="widget-count">{state.widgets.length} widgets</p>
        </aside>

        {/* Dashboard canvas */}
        <section className="editor-canvas">
          <h2>Dashboard canvas</h2>

          {state.widgets.length === 0 ? (
            <div className="empty-state">
              Add a widget to start building your dashboard.
            </div>
          ) : (
            <div className="editor-widget-grid">
              {state.widgets.map((widget) => {
                const isSelected = state.selectedWidgetId === widget.id;

                const widgetTitle = widget.title || widget.type;

                return (
                  <article
                    key={widget.id}
                    className={`editor-widget ${
                      isSelected ? "widget-selected" : ""
                    }`}
                  >
                    <div className="widget-header">
                      <h3>{widgetTitle}</h3>

                      <button
                        type="button"
                        className="remove-widget"
                        aria-label={`Remove ${widgetTitle}`}
                        disabled={isBusy}
                        onClick={() => handleRemoveWidget(widget.id)}
                      >
                        ×
                      </button>
                    </div>

                    <button
                      type="button"
                      className="widget-preview"
                      disabled={isBusy}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectWidget(widget.id)}
                    >
                      <WidgetThumbnail type={widget.type} />
                      <span className="widget-sample-label">Sample preview</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
