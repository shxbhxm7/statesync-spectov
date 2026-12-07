import { NavLink } from "react-router-dom";
import { useWorkspaceLogout } from "../context/WorkspaceLogoutContext.js";
import GlobalSyncIndicator from "./GlobalSyncIndicator.jsx";
const links = [
  ["/", "Home", "M3 10l9-7 9 7v10h-6v-7H9v7H3z"],
  ["/dashboards", "Dashboards", "M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 13h8v8h-8z"],
  ["/devices", "Devices", "M3 4h18v12H3z M8 21h8 M12 16v5"],
  ["/timeline", "Timeline", "M3 12a9 9 0 1 0 3-7 M3 3v6h6 M12 7v5l4 2"],
  ["/sync", "Sync Center", "M3 8h16l-4-4 M21 16H5l4 4 M19 8l-4 4 M5 16l4-4"],
  ["/settings", "Settings", "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6"],
];
export default function Sidebar() {
  const { supported, leaving, error, disabled, logout } = useWorkspaceLogout();
  return <aside className="sidebar">
    <div className="logo"><img src="/favicon.svg?v=2" alt="" width={28} height={28} className="brand-logo" />StateSync</div>
    <nav className="nav" aria-label="Main navigation">{links.map(([to,label,path]) => <NavLink key={to} to={to} end={to === "/"}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>{label}</NavLink>)}</nav>
    <GlobalSyncIndicator />
    <div className="role-card">Demo workspace · Editor</div>
    {supported && <div className="sidebar-logout">
      <button type="button" disabled={disabled} onClick={logout}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4" /></svg>
        {leaving ? "Signing out…" : "Logout"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>}
  </aside>;
}
