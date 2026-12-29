// Writes frontend/public/config.js with the backend URL.
//
// Why: VITE_API_URL is baked into the bundle at build time, but on Render the
// backend URL contains a random suffix that is only known after the services
// are created. Writing a small config.js after the build lets the browser read
// the real API URL at runtime, so the dashboard works without rebuilding.
//
// The value comes from the VITE_API_URL environment variable (set in the
// Render dashboard). If it is missing, the local default is used.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const apiUrl = (process.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const content = `// Generated at build time by scripts/write-config.mjs - do not edit by hand.
window.__CAMPUSCYCLE_CONFIG__ = {
  apiUrl: "${apiUrl}"
};
`;

const target = resolve(here, "..", "public", "config.js");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, content, "utf-8");

console.log(`[write-config] wrote ${target} with apiUrl=${apiUrl}`);
