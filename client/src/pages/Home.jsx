import DemoGuide from "../components/DemoGuide.jsx";
import CreateDashboardDialog from "../components/CreateDashboardDialog.jsx";
import "../styles/home-polish.css";
import "../styles/ivory-home.css";
import LoadingSkeleton from "../components/LoadingSkeleton.jsx";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import ResumeCard from "../components/ResumeCard.jsx";
import DashboardCard from "../components/DashboardCard.jsx";
import DeviceList from "../components/DeviceList.jsx";

import { describeLoadError } from "../utils/describeLoadError.js";
import { getDashboards, createDashboard, getDevices, deleteDashboard } from "../api.js";

import { deleteDashboardSnapshots } from "../storage/snapshotStorage.js";
import { useLatestLocalSession } from "../hooks/useLatestLocalSession.js";

export default function Home() {
  const navigate = useNavigate();

  const [devices, setDevices] = useState([]);
  const [dashboards, setDashboards] = useState([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState("");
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
    const controller = new AbortController();

    async function loadResources() {
      if (!online) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setDeviceError("");

      // Let the dashboard list render without waiting for device discovery.
      await Promise.allSettled([
        getDashboards({ signal: controller.signal })
          .then(value => { if (active) setDashboards(value); })
          .catch(cause => { if (active) setError(describeLoadError(cause)); })
          .finally(() => { if (active) setLoading(false); }),
        getDevices({ signal: controller.signal })
          .then(value => { if (active) setDevices(value); })
          .catch(cause => { if (active) setDeviceError(describeLoadError(cause)); }),
      ]);
    }

    void loadResources();

    return () => {
      active = false;
      controller.abort();
    };
  }, [online, reload]);

  function openCreateDialog() { setCreateError(""); setCreateOpen(true); }

  // Create a new dashboard
  async function handleCreateDashboard(title) {
    if (!online || creating) return;

    if (!title || title.length > 120) return;

    setCreating(true);
    setCreateError("");

    try {
      const dashboard = await createDashboard(title);

      setDashboards((previous) => [dashboard, ...previous]);

      setCreateOpen(false);
      navigate(`/editor/${dashboard.id}`);
    } catch (err) {
      setCreateError(err.message);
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

  const connectionLabel = !online ? "Offline mode" : error || deviceError ? "Connection issue" : "Online";

  function renderResumeSection() {
    if (resumeLoading) {
      return (
        <LoadingSkeleton kind="resume" />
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
    if (loading && dashboards.length === 0) {
      return <LoadingSkeleton kind="cards" />;
    }

    if (filteredDashboards.length === 0) {
      let message = "Create your first dashboard to experience automatic state recovery.";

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
      {createOpen && <CreateDashboardDialog online={online} creating={creating} error={createError} onSubmit={handleCreateDashboard} onClose={() => setCreateOpen(false)} />}
      <header className="topbar">
        <div className="workspace-search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input
          type="search"
          className="search-input"
          placeholder="Search dashboards..."
          aria-label="Search dashboards"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        /></div>

        <div className="topbar-actions">
          <div
            className={`sync-status ${online ? "" : "connection-offline"}`}
            role="status"
          >
            <span className="status-dot" />
            {connectionLabel}
          </div>
        </div>
      </header>

      <div className="workspace-heading"><div className="page-intro"><h1>Your workspace</h1><p>Continue your work across devices with seamless state recovery.</p></div>
          <button
            type="button"
            className="primary-button"
            onClick={openCreateDialog}
            disabled={creating || loading || !online}
            title={
              !online
                ? "Connect to the internet to create a dashboard"
                : undefined
            }
          >
            {creating ? "Creating..." : "+ New dashboard"}
          </button>
      </div>
      {globalThis.__STATESYNC_ENTRY_KIND__ === "demo" && <DemoGuide onCreate={openCreateDialog} disabled={creating || loading || !online} />}
      {renderResumeSection()}

      <p className="remote-recovery-link"><Link to="/devices">Resume a session from another device</Link></p>

      {error && online && (
        <div className="error-message" role="alert">
          {error}
          <button type="button" className="secondary-button" disabled={loading} onClick={() => setReload(value => value + 1)}>Retry loading</button>
        </div>
      )}

      <div className="home-grid">
        <section className="dashboards-section">
          <h2 className="section-title">Your dashboards ({filteredDashboards.length})</h2>

          {renderDashboards()}
        </section>

        <div>
          <DeviceList devices={devices} />

          {deviceError && online && (
            <div className="device-error" role="alert">
              Unable to load saved devices. {deviceError}
              <button type="button" className="secondary-button" disabled={loading} onClick={() => setReload(value => value + 1)}>Retry loading devices</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
