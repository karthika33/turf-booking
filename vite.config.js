import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === "true" ? "/turf-booking/" : "/",
  plugins: [react()],
    base: '/turf-booking/',

  server: {
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
