export default function WorkingTools({ state, dispatch, disabled }) {
  const calculations = state.calculations ?? {};
  const draft = state.unfinishedActions?.widgetDraft;
  const selected = state.widgets.find(w => w.id === state.selectedWidgetId);
  const draftWidget = state.widgets.find(w => w.id === draft?.widgetId);
  const first = typeof calculations.first === "string" ? calculations.first : "";
  const second = typeof calculations.second === "string" ? calculations.second : "";
  const total = Number(first) + Number(second);
  const valid = first.trim() && second.trim() && Number.isFinite(total);
  function changeCalculation(key, value) {
    dispatch({ type: "SET_CALCULATIONS", payload: { ...calculations, [key]: value } });
  }
  return <section className="widget-toolbar" aria-label="Recoverable working tools">
    <h3>Temporary calculation</h3>
    <label>First value <input type="number" value={first} disabled={disabled} onChange={e => changeCalculation("first", e.target.value)} /></label>
    <label>Second value <input type="number" value={second} disabled={disabled} onChange={e => changeCalculation("second", e.target.value)} /></label>
    <output aria-label="Calculation result">{valid ? total : "Enter two values"}</output>
    <h3>Unfinished widget configuration</h3>
    {draftWidget ? <>
      <p>Editing {draftWidget.title || draftWidget.type}</p>
      <label>Draft widget title <input maxLength={120} value={typeof draft.title === "string" ? draft.title : ""} disabled={disabled} onChange={e => dispatch({ type: "SET_WIDGET_DRAFT", payload: { ...draft, title: e.target.value } })} /></label>
      <button disabled={disabled} onClick={() => dispatch({ type: "APPLY_WIDGET_DRAFT" })}>Apply draft</button>
    </> : selected ? <button disabled={disabled} onClick={() => dispatch({ type: "SET_WIDGET_DRAFT", payload: { widgetId: selected.id, title: selected.title || selected.type } })}>Configure selected widget</button> : <p>Select a widget to start configuring it.</p>}
    {draft && <button disabled={disabled} onClick={() => dispatch({ type: "SET_WIDGET_DRAFT", payload: null })}>Discard draft</button>}
    <p>Working inputs and drafts are captured automatically.</p>
  </section>;
}
