import { authRequest, leaveWorkspace } from "../workspaceEntry.js";
import { workspace } from "../state/workspaceScope.js";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getDeviceId, getDeviceName } from "../state/deviceId.js";
import { saveDeviceName } from "../state/devicePreferences.js";
import { useSyncState } from "../hooks/useSync.js";
import { getNetworkPresentation } from "../sync/syncPresentation.js";
import "../styles/syncCenter.css";
import "../styles/settings.css";

export default function Settings() {
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  async function logout() {
    if (!window.confirm("Switch workspace? Local drafts remain on this device. Sync pending work first and keep access to your current workspace before leaving.")) return;
    setLeaving(true);
    setLogoutError("");
    try { await leaveWorkspace(); }
    catch (cause) { setLogoutError(cause.message || "Unable to sign out."); setLeaving(false); }
  }
  const [pairCode, setPairCode] = useState("");
  const [pairError, setPairError] = useState("");
  async function pair() { try { setPairError(""); setPairCode((await authRequest("pair", {}, workspace.id)).code); } catch(e) { setPairError(e.message); } }
  const [name, setName] = useState(getDeviceName);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { online } = useSyncState();

  function save(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      setName(saveDeviceName(name));
      setMessage("Device name saved. Other devices will see it after your next synchronized capture.");
    } catch (cause) {
      setError(cause.message || "Unable to save device name.");
    }
  }

  return (
    <section className="sync-center settings-page">
      <header className="sync-center-header"><div><h1>Settings</h1><p className="sync-muted">Manage your device and recovery preferences.</p></div></header>
      <section className="sync-engine-panel">
        <h2>Device identity</h2>
        <p className="sync-muted">Use a recognizable name for cross-device recovery. Renaming does not change your device ID or existing snapshots.</p>
        <form className="settings-form" onSubmit={save}>
          <label htmlFor="settings-device-name">Device name</label>
          <input id="settings-device-name" value={name} maxLength={100} required onChange={event => { setName(event.target.value); setMessage(""); setError(""); }} />
          <button className="sync-button" type="submit">Save device name</button>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert" className="sync-error">{error}</p>}
        </form>
        <details className="technical-details"><summary>Device details</summary><p className="settings-id">Device ID: {getDeviceId()}</p></details>
      </section>
      <section className="sync-engine-panel">
        <h2>Synchronization and recovery</h2>
        <dl className="settings-facts">
          <div><dt>Network status</dt><dd className={online === true ? "status-glow" : undefined} style={{ color: getNetworkPresentation(online).color }}>{online == null ? "Checking" : online ? "Online" : "Offline"}</dd></div>
          <div><dt>Automatic state capture</dt><dd>Enabled in editor</dd></div>
          <div><dt>Offline persistence</dt><dd>Local snapshots</dd></div>
          <div><dt>Conflict resolution</dt><dd>Manual</dd></div>
        </dl>
        <div className="settings-links"><Link to="/sync">Open Sync Center</Link><Link to="/timeline">Recovery timeline</Link></div>
      </section>
      {globalThis.__STATESYNC_ENTRY_KIND__ === "demo" && <section className="sync-engine-panel"><h2>Pair another device</h2><p>Open the live URL in another browser and enter this single-use code within 15 minutes.</p><button className="sync-button" onClick={pair}>Generate pairing code</button>{pairCode && <p role="status"><strong>{pairCode}</strong></p>}{pairError && <p role="alert">{pairError}</p>}</section>}
      {["private", "demo"].includes(globalThis.__STATESYNC_ENTRY_KIND__) && <section className="sync-engine-panel"><h2>Workspace access</h2><p className="sync-muted">Return to the welcome page. Local drafts are retained; demo access requires another paired device or a valid pairing code to return.</p><button type="button" className="sync-button" disabled={leaving || online === false} onClick={logout}>{leaving ? "Signing out…" : "Switch Workspace / Logout"}</button>{logoutError && <p role="alert" className="sync-error">{logoutError}</p>}</section>}
      <section className="sync-engine-panel"><h2>About StateSync</h2><p>Websites That Resume Themselves</p><p className="sync-muted">Local-first operational state continuity. Single-user demo workspace.</p></section>
    </section>
  );
}
