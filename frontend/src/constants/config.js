// Application configuration

const getPositiveNumber = (value, fallback) => {
  const number = Number(value);

  return Number.isFinite(number) && number > 0
    ? number
    : fallback;
};

// Application information
export const APP_NAME =
  import.meta.env.VITE_APP_NAME || "Krikbuzz Live";

// Default match
export const DEFAULT_MATCH_ID =
  import.meta.env.VITE_DEFAULT_MATCH_ID || "demo";

// REST API configuration
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api"
).replace(/\/+$/, "");

export const API_TIMEOUT = getPositiveNumber(
  import.meta.env.VITE_API_TIMEOUT,
  15000
);

// WebSocket URL configuration
const resolveWebSocketUrl = () => {
  const configuredUrl =
    import.meta.env.VITE_WS_URL || "/ws";

  const url = new URL(configuredUrl, window.location.origin);

  if (url.protocol === "https:") {
    url.protocol = "wss:";
  } else if (url.protocol === "http:") {
    url.protocol = "ws:";
  }

  if (!["ws:", "wss:"].includes(url.protocol)) {
    throw new Error("Invalid WebSocket URL");
  }

  return url.toString();
};

export const WS_URL = resolveWebSocketUrl();

// WebSocket reconnection settings
export const WS_RECONNECT_DELAY = getPositiveNumber(
  import.meta.env.VITE_WS_RECONNECT_DELAY,
  1000
);

export const WS_MAX_RECONNECT_DELAY = Math.max(
  WS_RECONNECT_DELAY,
  getPositiveNumber(
    import.meta.env.VITE_WS_MAX_RECONNECT_DELAY,
    30000
  )
);

// Local storage keys
export const STORAGE_KEYS = Object.freeze({
  TOKEN: "krikbuzz-token",
  USER: "krikbuzz-user",
  THEME: "krikbuzz-theme",
  LAST_SCORECARD: "krikbuzz-last-scorecard",
  NOTIFICATIONS: "krikbuzz-notifications",
});

// Application themes
export const THEMES = Object.freeze({
  DARK: "dark",
  LIGHT: "light",
});

// User roles
export const USER_ROLES = Object.freeze({
  FAN: "FAN",
  ADMIN: "ADMIN",
});

// Match status
export const MATCH_STATUS = Object.freeze({
  UPCOMING: "UPCOMING",
  LIVE: "LIVE",
  COMPLETED: "COMPLETED",
});

// Prediction buckets
export const PREDICTION_BUCKETS = Object.freeze([
  "0-5",
  "6-10",
  "11+",
]);

// WebSocket connection status
export const CONNECTION_STATUS = Object.freeze({
  CONNECTING: "connecting",
  CONNECTED: "connected",
  DISCONNECTED: "disconnected",
  RECONNECTING: "reconnecting",
  OFFLINE: "offline",
});

// WebSocket URL builder
export const buildWebSocketUrl = (
  matchId = DEFAULT_MATCH_ID,
  since = 0
) => {
  const url = new URL(WS_URL);

  const sequence =
    Number.isSafeInteger(since) && since >= 0
      ? since
      : 0;

  url.searchParams.set("matchId", matchId);
  url.searchParams.set("since", String(sequence));

  return url.toString();
};

// Environment information
export const IS_DEVELOPMENT = import.meta.env.DEV;
export const IS_PRODUCTION = import.meta.env.PROD;