import DeviceList from "../components/DeviceList.jsx";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import ResumeCard from "../components/ResumeCard.jsx";
import DashboardCard from "../components/DashboardCard.jsx";

import { getDashboards, createDashboard, getDevices } from "../api.js";

const demoSnapshot = {
  dashboardId: 2,
  title: "Q4 Sales Dashboard",
  deviceName: "Laptop A",
  step: 2,
  selectedWidget: "Bar chart widget",
  scrollPosition: "Row 3",
  unsavedChanges: 2,
  lastActive: "4 min ago",
};

export default function Home() {
  const navigate = useNavigate();
  const [devices, setDevices] = useState([]);
  const [deviceError, setDeviceError] = useState("");
  const [dashboards, setDashboards] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Retrieve dashboards from PostgreSQL
  useEffect(() => {
    getDashboards()
      .then((data) => {
        setDashboards(data);
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);
  useEffect(() => {
    getDevices()
      .then((data) => {
        setDevices(data);
      })
      .catch((err) => {
        setDeviceError(err.message);
      });
  }, []);

  // Create a new dashboard
  async function handleCreateDashboard() {
    const title = window.prompt("Enter dashboard name");

    if (!title || !title.trim()) {
      return;
    }

    setCreating(true);
    setError("");

    try {
      const dashboard = await createDashboard(title.trim());

      setDashboards((previous) => [dashboard, ...previous]);

      navigate(`/editor/${dashboard.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  // Filter dashboards by search query
  const filteredDashboards = dashboards.filter((dashboard) =>
    dashboard.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="home-page">
      <header className="topbar">
        <input
          type="search"
          className="search-input"
          placeholder="Search dashboards"
          aria-label="Search dashboards"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <div className="topbar-actions">
          <div className="sync-status">
            <span className="status-dot" />
            Sync status pending
          </div>

          <button
            className="primary-button"
            onClick={handleCreateDashboard}
            disabled={creating || loading}
          >
            {creating ? "Creating..." : "New dashboard"}
          </button>
        </div>
      </header>

      <ResumeCard snapshot={demoSnapshot} />

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <div className="home-grid">
        <section className="dashboards-section">
          <h2 className="section-title">Your dashboards</h2>

          {loading ? (
            <div className="empty-state">Loading dashboards...</div>
          ) : filteredDashboards.length === 0 ? (
            <div className="empty-state">
              {search
                ? "No matching dashboards found."
                : error
                  ? "Unable to load dashboards."
                  : "Create your first dashboard to get started."}
            </div>
          ) : (
            <div className="dashboard-grid">
              {filteredDashboards.map((dashboard, index) => (
                <DashboardCard
                  key={dashboard.id}
                  dashboard={dashboard}
                  index={index}
                />
              ))}
            </div>
          )}
        </section>
        <div>
          <DeviceList devices={devices} />

          {deviceError && (
            <p className="device-error" role="alert">
              Unable to load saved devices.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
