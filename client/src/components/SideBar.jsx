import { NavLink } from "react-router-dom";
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
  return <aside className="sidebar">
    <div className="logo"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 2 21 7v5l-5 3v-5l-4-2-4 2-5-3z M3 12l5-3v5l4 2 4-2 5 3-9 5-9-5z"/></svg>StateSync</div>
    <nav className="nav" aria-label="Main navigation">{links.map(([to,label,path]) => <NavLink key={to} to={to} end={to === "/"}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>{label}</NavLink>)}</nav>
    <GlobalSyncIndicator />
    <div className="role-card">Demo workspace · Editor</div>
  </aside>;
}
