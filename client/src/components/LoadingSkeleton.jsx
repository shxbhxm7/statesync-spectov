export default function LoadingSkeleton({ kind = "page" }) {
  return <div className={`loading-skeleton skeleton-${kind}`} role="status" aria-label="Loading content">
    {kind === "page" && <div className="skeleton-line skeleton-heading" />}
    {kind !== "cards" && <div className="skeleton-panel" />}
    {kind !== "resume" && <div className="dashboard-grid">{[0, 1, 2].map(id => <div className="skeleton-card" key={id}><div className="skeleton-panel"/><div className="skeleton-line"/><div className="skeleton-line short"/></div>)}</div>}
  </div>;
}
