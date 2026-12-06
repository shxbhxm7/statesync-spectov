import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import App from "./App.jsx";
import "./styles/monochrome.css";
import "./styles/production-polish.css";
import AppUpdate from "./components/AppUpdate.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
    <AppUpdate />
  </StrictMode>,
);
