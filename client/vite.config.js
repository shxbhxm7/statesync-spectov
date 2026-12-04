import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],

  server: {
    proxy: {
      "/api": "http://localhost:5000",
    },
  },

  test: {
    environment: "node",
    setupFiles: ["./src/test/indexedDBSetup.js"],
    isolate: true,
  },
});
