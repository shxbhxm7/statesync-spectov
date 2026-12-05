import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import ResumeCard from "../components/ResumeCard.jsx";
import DashboardCard from "../components/DashboardCard.jsx";
import DeviceList from "../components/DeviceList.jsx";

import { getDashboards, createDashboard, getDevices, deleteDashboard } from "../api.js";

import { deleteDashboardSnapshots } from "../storage/snapshotStorage.js";
import { useLatestLocalSession } from "../hooks/useLatestLocalSession.js";

export default function Home() {
  const navigate = useNavigate();

  const [devices, setDevices] = useState([]);
  const [dashboards, setDashboards] = useState([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const [error, setError] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const {
    session: resumeSession,
    loading: resumeLoading,
    error: resumeError,
  } = useLatestLocalSession();

  const [online, setOnline] = useState(navigator.onLine);

  // Track browser connectivity
  useEffect(() => {
    function updateConnection() {
      setOnline(navigator.onLine);
    }

    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);

    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  // Load remote resources independently
  useEffect(() => {
    let active = true;

    async function loadResources() {
      if (!online) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setDeviceError("");

      const [dashboardResult, deviceResult] = await Promise.allSettled([
        getDashboards(),
        getDevices(),
      ]);

      if (!active) return;

      if (dashboardResult.status === "fulfilled") {
        setDashboards(dashboardResult.value);
      } else {
        setError(dashboardResult.reason.message);
      }

      if (deviceResult.status === "fulfilled") {
        setDevices(deviceResult.value);
      } else {
        setDeviceError(deviceResult.reason.message);
      }

      setLoading(false);
    }

    void loadResources();

    return () => {
      active = false;
    };
  }, [online]);

  // Create a new dashboard
  async function handleCreateDashboard() {
    if (!online || creating) return;

    const title = window.prompt("Enter dashboard name")?.trim();

    if (!title) return;

    setCreating(true);
    setError("");

    try {
      const dashboard = await createDashboard(title);

      setDashboards((previous) => [dashboard, ...previous]);

      navigate(`/editor/${dashboard.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteDashboard(dashboard) {
    if (!online || deleting !== null) return;
    if (!window.confirm(`Permanently delete "${dashboard.title}" and its server recovery history? This cannot be undone.`)) return;
    setDeleting(dashboard.id);
    setError("");
    try {
      await deleteDashboard(dashboard.id);
      setDashboards(previous => previous.filter(item => item.id !== dashboard.id));
      try {
        await deleteDashboardSnapshots(dashboard.id);
      } catch (cause) {
        setError(`Dashboard deleted on server, but local cleanup failed: ${cause.message}`);
      }
    } catch (cause) {
      setError(cause.message);
    } finally {
      setDeleting(null);
    }
  }

  // Filter saved dashboards
  const searchQuery = search.trim().toLowerCase();

  const filteredDashboards = dashboards.filter((dashboard) =>
    dashboard.title.toLowerCase().includes(searchQuery),
  );

  const connectionLabel = online ? "Online" : "Offline mode";

  function renderResumeSection() {
    if (resumeLoading) {
      return (
        <div className="empty-state">Checking for unfinished sessions...</div>
      );
    }

    if (resumeError) {
      return (
        <div className="error-message" role="alert">
          Unable to retrieve local working state. {resumeError}
        </div>
      );
    }

    return <ResumeCard session={resumeSession} />;
  }

  function renderDashboards() {
    if (loading) {
      return <div className="empty-state">Loading dashboards...</div>;
    }

    if (filteredDashboards.length === 0) {
      let message = "Create your first dashboard to get started.";

      if (!online) {
        message =
          "Saved dashboard list is unavailable offline. " +
          "You can still resume your captured local session.";
      } else if (error) {
        message = "Unable to load dashboards.";
      } else if (searchQuery) {
        message = "No matching dashboards found.";
      }

      return <div className="empty-state">{message}</div>;
    }

    return (
      <div className="dashboard-grid">
        {filteredDashboards.map((dashboard, index) => (
          <DashboardCard
            key={dashboard.id}
            dashboard={dashboard}
            index={index}
            onDelete={handleDeleteDashboard}
            deleteDisabled={!online || deleting !== null}
            deleting={deleting === dashboard.id}
          />
        ))}
      </div>
    );
  }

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
          <div
            className={`sync-status ${online ? "" : "connection-offline"}`}
            role="status"
          >
            <span className="status-dot" />
            {connectionLabel}
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={handleCreateDashboard}
            disabled={creating || loading || !online}
            title={
              !online
                ? "Connect to the internet to create a dashboard"
                : undefined
            }
          >
            {creating ? "Creating..." : "New dashboard"}
          </button>
        </div>
      </header>

      {renderResumeSection()}

      <p><Link to="/devices">Resume a session from another device</Link></p>

      {error && online && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <div className="home-grid">
        <section className="dashboards-section">
          <h2 className="section-title">Your dashboards</h2>

          {renderDashboards()}
        </section>

        <div>
          <DeviceList devices={devices} />

          {deviceError && online && (
            <p className="device-error" role="alert">
              Unable to load saved devices.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
