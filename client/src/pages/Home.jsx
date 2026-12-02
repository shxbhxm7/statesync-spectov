import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import ResumeCard from "../components/ResumeCard.jsx";
import DashboardCard from "../components/DashboardCard.jsx";
import DeviceList from "../components/DeviceList.jsx";

import { getDashboards, createDashboard, getDevices } from "../api.js";

import { getLatestLocalSession } from "../services/sessionService.js";

export default function Home() {
  const navigate = useNavigate();

  const [devices, setDevices] = useState([]);
  const [dashboards, setDashboards] = useState([]);
  const [resumeSession, setResumeSession] = useState(null);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [resumeLoading, setResumeLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const [resumeError, setResumeError] = useState("");

  const [online, setOnline] = useState(navigator.onLine);

  // Load local session independently of network requests
  useEffect(() => {
    let active = true;

    async function loadResumeSession() {
      try {
        const session = await getLatestLocalSession();

        if (active) {
          setResumeSession(session);
          setResumeError("");
        }
      } catch (err) {
        if (active) {
          setResumeError(err.message);
        }
      } finally {
        if (active) {
          setResumeLoading(false);
        }
      }
    }

    void loadResumeSession();

    return () => {
      active = false;
    };
  }, []);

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
