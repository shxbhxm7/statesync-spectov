import { offlineShell } from "./offlineShell.js";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), offlineShell()],

  server: {
    proxy: {
      "/api": "http://localhost:5000",
      "/ws": { target: "ws://localhost:5000", ws: true },
    },
  },

  test: {
    environment: "node",
    setupFiles: ["./src/test/indexedDBSetup.js"],
    isolate: true,
  },
});
