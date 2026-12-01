import { useEffect, useReducer, useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  initialState,
  stateReducer,
  createWidget,
} from "../state/StateEngine.js";

import { getDashboard, updateDashboard } from "../api.js";

import StepBar from "../components/StepBar.jsx";

export default function Editor() {
  const { id } = useParams();

  const [state, dispatch] = useReducer(stateReducer, initialState);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Load dashboard from PostgreSQL
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");
    setMessage("");

    getDashboard(id)
      .then((dashboard) => {
        if (!cancelled) {
          dispatch({
            type: "LOAD_DASHBOARD",
            payload: dashboard,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  function handleAddWidget(type, title) {
    dispatch({
      type: "ADD_WIDGET",
      payload: createWidget(type, title),
    });

    setMessage("");
  }

  function handleRemoveWidget(widgetId) {
    dispatch({
      type: "REMOVE_WIDGET",
      payload: widgetId,
    });

    setMessage("");
  }

  async function handleSave() {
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

  if (loading) {
    return <div className="empty-state">Loading dashboard...</div>;
  }

  if (state.dashboardId !== Number(id)) {
    return (
      <div className="error-message">
        {error || "Dashboard not found."}
        <p>
          <Link to="/">Return to home</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="editor-page">
      <Link to="/" className="back-link">
        ← Back to home
      </Link>

      <header className="editor-header">
        <div className="editor-heading">
          <input
            className="editor-title-input"
            aria-label="Dashboard title"
            value={state.title}
            maxLength={120}
            disabled={saving}
            onChange={(event) => {
              dispatch({
                type: "SET_TITLE",
                payload: event.target.value,
              });
              setMessage("");
            }}
          />

          <p className="editor-meta">
            Version {state.baseVersion}
            {" · "}
            {state.unsavedChanges > 0
              ? `${state.unsavedChanges} unsaved changes`
              : "No unsaved dashboard changes"}
          </p>
        </div>

        <button
          className="primary-button"
          onClick={handleSave}
          disabled={saving || state.unsavedChanges === 0 || !state.title.trim()}
        >
          {saving ? "Saving..." : "Save dashboard"}
        </button>
      </header>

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

      <div className="editor-workflow">
        <StepBar currentStep={state.step} />

        <div className="workflow-actions">
          <button
            className="secondary-button"
            disabled={state.step === 0 || saving}
            onClick={() =>
              dispatch({
                type: "SET_STEP",
                payload: state.step - 1,
              })
            }
          >
            Previous
          </button>

          <button
            className="secondary-button"
            disabled={state.step === 3 || saving}
            onClick={() =>
              dispatch({
                type: "SET_STEP",
                payload: state.step + 1,
              })
            }
          >
            Next
          </button>
        </div>
      </div>

      <div className="editor-layout">
        <aside className="widget-toolbar">
          <h3>Add widgets</h3>

          <button
            disabled={saving}
            onClick={() => handleAddWidget("bar", "Bar chart")}
          >
            + Bar chart
          </button>

          <button
            disabled={saving}
            onClick={() => handleAddWidget("line", "Line chart")}
          >
            + Line chart
          </button>

          <button
            disabled={saving}
            onClick={() => handleAddWidget("kpi", "KPI card")}
          >
            + KPI card
          </button>

          <p className="widget-count">{state.widgets.length} widgets</p>
        </aside>

        <section className="editor-canvas">
          <h2>Dashboard canvas</h2>

          {state.widgets.length === 0 ? (
            <div className="empty-state">
              Add a widget to start building your dashboard.
            </div>
          ) : (
            <div className="editor-widget-grid">
              {state.widgets.map((widget) => (
                <article
                  key={widget.id}
                  className={`editor-widget ${
                    state.selectedWidgetId === widget.id
                      ? "widget-selected"
                      : ""
                  }`}
                >
                  <div className="widget-header">
                    <h3>{widget.title || widget.type}</h3>

                    <button
                      className="remove-widget"
                      aria-label={`Remove ${widget.title || widget.type}`}
                      disabled={saving}
                      onClick={() => handleRemoveWidget(widget.id)}
                    >
                      ×
                    </button>
                  </div>

                  <button
                    className="widget-preview"
                    disabled={saving}
                    aria-pressed={state.selectedWidgetId === widget.id}
                    onClick={() =>
                      dispatch({
                        type: "SELECT_WIDGET",
                        payload: widget.id,
                      })
                    }
                  >
                    {widget.type.toUpperCase()} WIDGET
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
