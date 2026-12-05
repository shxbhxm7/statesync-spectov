import { lazy, Suspense } from "react";
import LoadingSkeleton from "./components/LoadingSkeleton.jsx";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import SyncProvider from "./context/SyncProvider.jsx";
const SyncCenter = lazy(() => import("./pages/SyncCenter.jsx"));
import Sidebar from "./components/SideBar.jsx";
const Home = lazy(() => import("./pages/Home.jsx"));
const Editor = lazy(() => import("./pages/Editor.jsx"));
const Timeline = lazy(() => import("./pages/Timeline.jsx"));
const Devices = lazy(() => import("./pages/Devices.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));

export default function App() {
  return (
    <SyncProvider>
      <BrowserRouter>
        <div className="layout">
          <Sidebar />

          <main className="main">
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
          </main>
        </div>
      </BrowserRouter>
    </SyncProvider>
  );
}
