import { pageTitle } from "./utils/pageTitle.js";
import { lazy, Suspense, useEffect } from "react";
import LoadingSkeleton from "./components/LoadingSkeleton.jsx";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import SyncProvider from "./context/SyncProvider.jsx";
import WorkspaceLogoutProvider from "./context/WorkspaceLogoutProvider.jsx";
const SyncCenter = lazy(() => import("./pages/SyncCenter.jsx"));
import Sidebar from "./components/SideBar.jsx";
import Home from "./pages/Home.jsx";
import RouteErrorBoundary from "./components/RouteErrorBoundary.jsx";
import "./styles/demo-reliability.css";
import "./styles/release-controls.css";
const Editor = lazy(() => import("./pages/Editor.jsx"));
const Timeline = lazy(() => import("./pages/Timeline.jsx"));
const Devices = lazy(() => import("./pages/Devices.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));

function WorkspaceRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => { document.title = pageTitle(location.pathname); }, [location.pathname]);
  return (
    <RouteErrorBoundary key={location.pathname} onHome={() => {
      if (location.pathname === "/") window.location.reload();
      else navigate("/", { replace: true });
    }}>
      <Suspense fallback={<LoadingSkeleton />}><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dashboards" element={<Home />} />
        <Route path="/editor" element={<Navigate to="/" replace />} />
        <Route path="/editor/:id" element={<Editor />} />
        <Route path="/timeline" element={<Timeline />} />
        <Route path="/devices" element={<Devices />} />
        <Route path="/sync" element={<SyncCenter />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </RouteErrorBoundary>
  );
}

export default function App() {
  return (
    <SyncProvider>
      <WorkspaceLogoutProvider>
        <BrowserRouter>
          <div className="layout">
            <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById("main-content")?.focus(); }}>Skip to main content</a>
            <Sidebar />

            <main className="main" id="main-content" tabIndex={-1}>
              <WorkspaceRoutes />
            </main>
          </div>
        </BrowserRouter>
      </WorkspaceLogoutProvider>
    </SyncProvider>
  );
}
