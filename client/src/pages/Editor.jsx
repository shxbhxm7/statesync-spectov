import { useWorkspaceLogout } from "../context/WorkspaceLogoutContext.js";
import StateInspector from "../components/StateInspector.jsx";
import LoadingSkeleton from "../components/LoadingSkeleton.jsx";
import { useEffect, useLayoutEffect, useReducer, useState, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";

import {
  initialState,
  stateReducer,
  createWidget,
} from "../state/StateEngine.js";

import { describeLoadError } from "../utils/describeLoadError.js";
import { getDashboard, updateDashboard } from "../api.js";

import { isDashboardConflict, resolveDashboardConflict } from "../services/dashboardConflict.js";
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
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(null);

  const dashboardLoaded = !loading && state.dashboardId === dashboardId;

  const capture = useStateCapture(state, dashboardLoaded);

  useScrollCapture(dispatch, dashboardLoaded);

  const { leaving: signingOut, registerPreparation } = useWorkspaceLogout();
  const flushCapture = capture.flush;
  useLayoutEffect(() => registerPreparation(async () => {
    if (saving || leaving) throw new Error("Wait for the current dashboard operation to finish before signing out.");
    if (dashboardLoaded) {
      try { await flushCapture(); }
      catch { throw new Error("Unable to confirm local persistence. Retry state capture before signing out."); }
    }
  }), [registerPreparation, saving, leaving, dashboardLoaded, flushCapture]);

  const isBusy = saving || leaving || signingOut;

  const canSave =
    !isBusy && state.unsavedChanges > 0 && Boolean(state.title.trim());

  // Load dashboard from PostgreSQL
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setConflict(null);
      setError("");
      setMessage("");

      try {
        const action = await loadEditorSession(dashboardId, {
          signal: controller.signal,
        });

        if (!cancelled) {
          dispatch(action);
        }
      } catch (err) {
        if (!cancelled) {
          dispatch({ type: "RESET_STATE" });
          setError(describeLoadError(err));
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
  }, [dashboardId, reload]);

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
      if (isDashboardConflict(err)) await reviewConflict();
      else setError(describeLoadError(err));
    } finally {
      setSaving(false);
    }
  }

  async function reviewConflict() {
    try {
      setConflict(await getDashboard(dashboardId));
      setError("");
    } catch (err) {
      setError("Version conflict. Unable to load the latest version. Retry Save to review again. " + describeLoadError(err));
    }
  }

  async function handleResolve(choice) {
    if (isBusy || !conflict) return;
    setSaving(true);
    setError("");
    try {
      await capture.flush();
      const action = await resolveDashboardConflict(state, conflict, choice);
      dispatch(action);
      setConflict(null);
      setMessage("Conflict resolved. Both versions were archived in Timeline.");
    } catch (err) {
      if (isDashboardConflict(err)) await reviewConflict();
      else setError(describeLoadError(err));
    } finally {
      setSaving(false);
    }
  }

  // Loading state
  if (loading) {
    return <LoadingSkeleton />;
  }

  // Dashboard not found
  if (!dashboardLoaded) {
    return (
      <div className="error-message" role="alert">
        {error || "Dashboard not found."}
        <button type="button" className="secondary-button" onClick={() => setReload(value => value + 1)}>Retry loading dashboard</button>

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
            className="primary-button editor-save-button"
            aria-busy={saving}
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

      {conflict && (
        <section className="widget-toolbar" aria-label="Dashboard version conflict">
          <h2>Dashboard version conflict</h2>
          <p role="status">A newer saved dashboard exists. Review both versions before choosing. Both will be archived in Timeline before replacement.</p>
          <div className="editor-widget-grid">
            {[{ title: state.title, widgets: state.widgets, version: state.baseVersion, label: "Your working version" },
              { ...conflict, label: "Latest server version" }].map(version => (
              <article className="editor-widget" key={version.label}>
                <h3>{version.label} · Version {version.version}</h3>
                <p>{version.title}</p>
                <p>{version.widgets?.length ?? 0} widgets</p>
                <details><summary>Review widget data</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(version.widgets, null, 2)}</pre></details>
              </article>
            ))}
          </div>
          <div className="workflow-actions" style={{ flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="primary-button" disabled={isBusy || !state.title.trim()} onClick={() => handleResolve("local")}>Keep my changes</button>
            <button type="button" className="secondary-button" disabled={isBusy} onClick={() => handleResolve("server")}>Use server version</button>
            <button type="button" className="secondary-button" disabled={isBusy} onClick={() => setConflict(null)}>Continue editing</button>
          </div>
        </section>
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

      <StateInspector capture={capture} />

      <WorkingTools state={state} dispatch={dispatch} disabled={isBusy} />

      <div className="editor-layout">
        {/* Widget toolbar */}
        <aside className="widget-toolbar widget-library">
          <h3>Widgets</h3>
          <p className="widget-count">Add visual elements to your dashboard.</p>

          {WIDGET_TYPES.map(({ type, title }) => (
            <button
              key={type}
              type="button"
              disabled={isBusy}
              onClick={() => handleAddWidget(type, title)}
            >
              <WidgetThumbnail type={type} />
              <span className="widget-add-label">
                {title}
                <span aria-hidden="true">+</span>
              </span>
            </button>
          ))}

          <p className="widget-count">{state.widgets.length} widgets</p>
        </aside>

        {/* Dashboard canvas */}
        <section className="editor-canvas">
          <h2>Dashboard canvas</h2>

          {state.widgets.length === 0 ? (
            <div className="empty-state">
              Add a widget from the widget library to begin capturing your working session.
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
                      <span className="widget-sample-label">
                        Sample preview
                      </span>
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
