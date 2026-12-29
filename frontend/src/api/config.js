// Runtime configuration for the CampusCycle dashboard.
//
// The backend URL can come from three places, in this order:
//   1. window.__CAMPUSCYCLE_CONFIG__.apiUrl   (runtime config.js, no rebuild needed)
//   2. import.meta.env.VITE_API_URL            (build time, from the Render env var)
//   3. http://127.0.0.1:8000                   (local development)
//
// On Render the backend URL contains a random suffix that is only known after
// the services exist, so config.js is written by scripts/write-config.mjs
// during the build. This keeps the dashboard working without a code change.

const runtimeConfig = (typeof window !== "undefined" && window.__CAMPUSCYCLE_CONFIG__) || {};

const configuredUrl = runtimeConfig.apiUrl || import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export const API_URL = configuredUrl.replace(/\/$/, "");
