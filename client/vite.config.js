import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, forward API and socket traffic to the Express server.
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from /virtual-classroom/ instead of /
  base: process.env.BASE_PATH || "/",
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5000",
      "/socket.io": { target: "http://localhost:5000", ws: true },
    },
  },
});
