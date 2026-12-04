import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import SyncProvider from "./context/SyncProvider.jsx";
import SyncCenter from "./pages/SyncCenter.jsx";
import Sidebar from "./components/SideBar.jsx";
import Home from "./pages/Home.jsx";
import Editor from "./pages/Editor.jsx";
import Timeline from "./pages/Timeline.jsx";
import Devices from "./pages/Devices.jsx";
import Settings from "./pages/Settings.jsx";

export default function App() {
  return (
    <SyncProvider>
      <BrowserRouter>
        <div className="layout">
          <Sidebar />

          <main className="main">
            <Routes>
              <Route path="/" element={<Home />} />

              <Route path="/dashboards" element={<Home />} />

              <Route path="/editor" element={<Navigate to="/" replace />} />

              <Route path="/editor/:id" element={<Editor />} />

              <Route path="/timeline" element={<Timeline />} />

              <Route path="/devices" element={<Devices />} />

              <Route path="/sync" element={<SyncCenter />} />

              <Route path="/settings" element={<Settings />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </SyncProvider>
  );
}
