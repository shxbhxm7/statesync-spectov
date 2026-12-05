import { Link } from "react-router-dom";

import WidgetThumbnail from "./WidgetThumbnail.jsx";

function formatDate(value) {
  const date = new Date(value);

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60000),
  );

  if (minutes < 1) {
    return "Edited just now";
  }

  if (minutes < 60) {
    return `Edited ${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `Edited ${hours} hr ago`;
  }

  const days = Math.floor(hours / 24);

  if (days === 1) {
    return "Edited yesterday";
  }

  return `Edited ${days} days ago`;
}

export default function DashboardCard({ dashboard, onDelete, deleteDisabled, deleting }) {
  return (
    <article className="dashboard-card">
      <Link to={`/editor/${dashboard.id}`} className="dashboard-card-link">
      <div className="dashboard-preview">
        {dashboard.widgets?.length ? <><WidgetThumbnail type={dashboard.widgets[0].type} /><span className="widget-sample-label">Sample preview</span></> : <span className="preview-empty">No widgets yet</span>}
      </div>

      <h3 className="dashboard-title">{dashboard.title}</h3>

      <div className="dashboard-status">
        <span className="dashboard-status-dot" />
        Version {dashboard.version}
      </div>

      <p className="dashboard-date">{formatDate(dashboard.updated_at)}</p>
      </Link>
      <button type="button" className="dashboard-delete" disabled={deleteDisabled}
        aria-label={`Delete ${dashboard.title}`} onClick={() => onDelete(dashboard)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
        {deleting ? "Deleting…" : "Delete"}
      </button>
    </article>
  );
}
