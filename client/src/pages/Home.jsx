export default function Home() {
  return (
    <div className="home-page">
      <header className="topbar">
        <input
          type="search"
          className="search-input"
          placeholder="Search dashboards"
          aria-label="Search dashboards"
        />

        <div className="topbar-actions">
          <div className="sync-status">
            <span className="status-dot"></span>
            Sync status pending
          </div>

          <button className="primary-button">New dashboard</button>
        </div>
      </header>
    </div>
  );
}
