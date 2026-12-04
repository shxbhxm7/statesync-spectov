import { NavLink } from "react-router-dom";
import GlobalSyncIndicator from "./GlobalSyncIndicator.jsx";
export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="logo">StateSync</div>

      <nav className="nav" aria-label="Main navigation">
        <NavLink to="/" end>
          Home
        </NavLink>

        <NavLink to="/dashboards">My dashboards</NavLink>

        <NavLink to="/timeline">State timeline</NavLink>

        <NavLink to="/devices">Devices</NavLink>

        <NavLink to="/sync">Synchronization</NavLink>

        <NavLink to="/settings">Settings</NavLink>
      </nav>

      <GlobalSyncIndicator />

      <div className="role-card">
        <div>
          Role: <strong>Editor</strong>
        </div>

        <div>Can edit and publish dashboards</div>
      </div>
    </aside>
  );
}
