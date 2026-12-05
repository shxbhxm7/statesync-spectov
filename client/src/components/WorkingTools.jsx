import "../styles/calculator-polish.css";

export default function WorkingTools({ state, dispatch, disabled }) {
  const calculations = state.calculations ?? {};
  const draft = state.unfinishedActions?.widgetDraft;
  const selected = state.widgets.find((w) => w.id === state.selectedWidgetId);
  const draftWidget = state.widgets.find((w) => w.id === draft?.widgetId);
  const first =
    typeof calculations.first === "string" ? calculations.first : "";
  const second =
    typeof calculations.second === "string" ? calculations.second : "";
  const total = Number(first) + Number(second);
  const valid = first.trim() && second.trim() && Number.isFinite(total);
  function changeCalculation(key, value) {
    dispatch({
      type: "SET_CALCULATIONS",
      payload: { ...calculations, [key]: value },
    });
  }
  return (
    <section
      className="widget-toolbar working-tools"
      aria-label="Recoverable working tools"
    >
      <header className="working-tools-header">
        <h3>Temporary calculations</h3>
        <span>Automatically captured</span>
      </header>
      <div className="working-tools-grid">
        <div className="calculation-panel">
          <div className="calculation-row">
            <label>
              First value
              <input
                type="number"
                value={first}
                disabled={disabled}
                onChange={(e) => changeCalculation("first", e.target.value)}
              />
            </label>
            <span className="calculation-operator" aria-hidden="true">
              +
            </span>
            <label>
              Second value
              <input
                type="number"
                value={second}
                disabled={disabled}
                onChange={(e) => changeCalculation("second", e.target.value)}
              />
            </label>
          </div>
          <output
            className="calculation-result"
            aria-label="Calculation result"
            aria-live="polite"
          >
            <span>Result =</span>
            <strong>{valid ? total : "—"}</strong>
          </output>
        </div>
        <div className="configuration-panel">
          <h3>Unfinished widget configuration</h3>
          {draftWidget ? (
            <>
              <p>Editing {draftWidget.title || draftWidget.type}</p>
              <label>
                Draft widget title
                <input
                  maxLength={120}
                  value={typeof draft.title === "string" ? draft.title : ""}
                  disabled={disabled}
                  onChange={(e) =>
                    dispatch({
                      type: "SET_WIDGET_DRAFT",
                      payload: { ...draft, title: e.target.value },
                    })
                  }
                />
              </label>
            </>
          ) : (
            !selected && (
              <div className="configuration-empty">
                <strong>No widget selected</strong>
                <p>Select a widget from the canvas to configure it.</p>
              </div>
            )
          )}
          {(draft || selected) && (
            <div className="draft-actions">
              {draftWidget ? (
                <button
                  type="button"
                  className="draft-apply"
                  disabled={disabled}
                  onClick={() => dispatch({ type: "APPLY_WIDGET_DRAFT" })}
                >
                  Apply draft
                </button>
              ) : (
                selected && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      dispatch({
                        type: "SET_WIDGET_DRAFT",
                        payload: {
                          widgetId: selected.id,
                          title: selected.title || selected.type,
                        },
                      })
                    }
                  >
                    Configure selected widget
                  </button>
                )
              )}
              {draft && (
                <button
                  type="button"
                  className="draft-discard"
                  disabled={disabled}
                  onClick={() =>
                    dispatch({ type: "SET_WIDGET_DRAFT", payload: null })
                  }
                >
                  Discard draft
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <footer className="working-tools-footer">
        Working inputs and unfinished drafts are captured automatically.
      </footer>
    </section>
  );
}
