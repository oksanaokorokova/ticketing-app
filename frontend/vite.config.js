import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite configuration for the React app.
export default defineConfig({
  plugins: [react()],
  server: {
    // Port the dev server listens on inside the container.
    port: 5173,
    // When the browser asks the frontend for "/api/...", forward that
    // request to the backend container. This lets the frontend talk to
    // the backend without worrying about cross-origin issues.
    proxy: {
      "/api": {
        target: "http://backend:3000",
        changeOrigin: true,
        // Strip the "/api" prefix before passing to the backend,
        // so "/api/health" becomes "/health" on the backend.
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
