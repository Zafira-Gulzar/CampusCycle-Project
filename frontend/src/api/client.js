// Small wrapper around fetch for the CampusCycle API.
// The backend URL comes from VITE_API_URL (frontend/.env), default localhost.

export const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

// Remove empty filter values and build a query string
export function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, value);
    }
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (error) {
    throw new Error(`Cannot reach the API at ${API_URL}. Is the backend running?`);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail)) message = body.detail.map((d) => d.msg).join("; ");
    } catch (error) {
      // keep the generic message
    }
    throw new Error(message);
  }
  return response.json();
}

export function getJson(path, params) {
  return request(`${path}${buildQuery(params)}`);
}

export function postJson(path, body) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// --------------------------------
// Endpoint helpers
// --------------------------------

export const api = {
  health: () => getJson("/health"),
  options: () => getJson("/api/options"),
  kpis: (filters) => getJson("/api/kpis", filters),
  insights: () => getJson("/api/insights"),
  grouped: (groupBy, filters) => getJson("/api/analytics/grouped", { group_by: groupBy, ...filters }),
  heatmap: (filters) => getJson("/api/analytics/heatmap", filters),
  weekly: (filters) => getJson("/api/analytics/weekly", filters),
  hours: (filters) => getJson("/api/analytics/hours", filters),
  data: (params) => getJson("/api/data", params),
  metrics: () => getJson("/api/model/metrics"),
  predict: (input) => postJson("/api/predict", input),
  scenario: (scenarios) => postJson("/api/scenario", { scenarios }),
  ask: (question) => postJson("/api/assistant/ask", { question }),
  sources: () => getJson("/api/assistant/sources"),
};

// --------------------------------
// Formatting and labels
// --------------------------------

export const numberFormat = new Intl.NumberFormat("en-US");

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return numberFormat.format(Math.round(Number(value) * 100) / 100);
}

export const SEASON_LABELS = { 1: "Spring", 2: "Summer", 3: "Fall", 4: "Winter" };
export const WEATHER_LABELS = {
  1: "Clear / few clouds",
  2: "Mist / cloudy",
  3: "Light rain / snow",
  4: "Heavy rain / snow",
};
export const DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Short labels used as keys in the heatmap rows returned by the API
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function labelFor(dimension, key) {
  const k = Number(key);
  if (dimension === "month") return MONTH_LABELS[k - 1] || String(key);
  if (dimension === "season") return SEASON_LABELS[k] || String(key);
  if (dimension === "weather") return WEATHER_LABELS[k] || String(key);
  if (dimension === "dayofweek") return DAY_LABELS[k] || String(key);
  if (dimension === "hour") return `${String(k).padStart(2, "0")}:00`;
  return String(key);
}

export const DEFAULT_PREDICTION = {
  season: 2,
  holiday: 0,
  workingday: 1,
  weather: 1,
  temp: 20,
  atemp: 22,
  humidity: 50,
  windspeed: 12,
  year: 2012,
  month: 6,
  hour: 17,
  dayofweek: 2,
};
