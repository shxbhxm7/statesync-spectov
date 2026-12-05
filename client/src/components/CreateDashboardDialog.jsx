import { useEffect, useRef, useState } from "react";

export default function CreateDashboardDialog({ online, creating, error, onSubmit, onClose }) {
  const dialog = useRef(null);
  const [title, setTitle] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  function submit(event) {
    event.preventDefault();
    if (online && !creating && title.trim()) void onSubmit(title.trim());
  }
  return (
    <dialog ref={dialog} className="create-dashboard-dialog" aria-labelledby="create-dashboard-title" onCancel={event => { event.preventDefault(); if (!creating) onClose(); }}>
      <form onSubmit={submit}>
        <div className="create-dialog-heading">
          <h2 id="create-dashboard-title">New dashboard</h2>
          <button type="button" className="create-dialog-close" aria-label="Close" disabled={creating} onClick={onClose}>×</button>
        </div>
        <p>Create a workspace for your charts and metrics.</p>
        <label htmlFor="new-dashboard-name">Dashboard name</label>
        <input id="new-dashboard-name" placeholder="e.g. Revenue Analytics" value={title} onChange={event => setTitle(event.target.value)} required maxLength={120} disabled={creating} />
        <div className="create-dialog-count">{title.length}/120</div>
        {(!online || error) && <p className="create-dialog-error" role="alert">{!online ? "Reconnect to create a dashboard." : error}</p>}
        <div className="create-dialog-actions">
          <button type="button" className="secondary-button" disabled={creating} onClick={onClose}>Cancel</button>
          <button type="submit" className="primary-button" disabled={creating || !online || !title.trim()}>{creating ? "Creating…" : "Create dashboard"}</button>
        </div>
      </form>
    </dialog>
  );
}
