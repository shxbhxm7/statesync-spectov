import { Link } from "react-router-dom";

const previewColors = ["#eef0fc", "#ecfdf5", "#f0f3f7"];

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

export default function DashboardCard({ dashboard, index = 0 }) {
  return (
    <Link to={`/editor/${dashboard.id}`} className="dashboard-card">
      <div
        className="dashboard-preview"
        style={{
          backgroundColor: previewColors[index % previewColors.length],
        }}
      />

      <h3 className="dashboard-title">{dashboard.title}</h3>

      <div className="dashboard-status">
        <span className="dashboard-status-dot" />
        Version {dashboard.version}
      </div>

      <p className="dashboard-date">{formatDate(dashboard.updated_at)}</p>
    </Link>
  );
}
