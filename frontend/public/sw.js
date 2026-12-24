// ========================================
// KRIKBUZZ LIVE - SERVICE WORKER
// ========================================

const CACHE_NAME = "krikbuzz-static-v1";

// Avoid caching during Vite development
const isDevelopment = self.location.port === "5173";

// Important application files
const STATIC_FILES = [
  "/",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/icons/icon-96.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/images/cricket-hero.png",
];

// ========================================
// INSTALL SERVICE WORKER
// ========================================

self.addEventListener("install", (event) => {
  event.waitUntil(installWorker());
});

async function installWorker() {
  if (!isDevelopment) {
    const cache = await caches.open(CACHE_NAME);

    await cache.addAll(STATIC_FILES);
  }

  await self.skipWaiting();
}

// ========================================
// ACTIVATE SERVICE WORKER
// ========================================

self.addEventListener("activate", (event) => {
  event.waitUntil(activateWorker());
});

async function activateWorker() {
  const cacheNames = await caches.keys();

  // Remove older Krikbuzz caches
  for (const name of cacheNames) {
    if (
      name.startsWith("krikbuzz-static-") &&
      name !== CACHE_NAME
    ) {
      await caches.delete(name);
    }
  }

  // Control currently open tabs
  await self.clients.claim();
}

// ========================================
// HANDLE NETWORK REQUESTS
// ========================================

self.addEventListener("fetch", (event) => {
  const request = event.request;

  const url = new URL(request.url);

  // Skip caching during development
  if (isDevelopment) {
    return;
  }

  // Only handle GET requests
  if (request.method !== "GET") {
    return;
  }

  // Ignore external websites
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache backend or WebSocket requests
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/ws")
  ) {
    return;
  }

  // Ignore authenticated requests
  if (request.headers.has("Authorization")) {
    return;
  }

  // Handle page navigation
  if (
    request.mode === "navigate" &&
    url.pathname === "/"
  ) {
    event.respondWith(loadPage(request));

    return;
  }

  // Cache application assets
  if (
    url.pathname.startsWith("/assets/") ||
    STATIC_FILES.includes(url.pathname)
  ) {
    event.respondWith(loadStaticFile(request));
  }
});

// ========================================
// NETWORK FIRST FOR APPLICATION PAGE
// ========================================

async function loadPage(request) {
  try {
    const response = await fetch(request);

    // Save only the public homepage
    if (
      response.ok &&
      !response.redirected &&
      !new URL(request.url).search &&
      response.headers
        .get("Content-Type")
        ?.includes("text/html")
    ) {
      await saveToCache("/", response);
    }

    return response;
  } catch {
    // Use saved application page when offline
    const cache = await caches.open(CACHE_NAME);

    const savedPage = await cache.match("/");

    if (savedPage) {
      return savedPage;
    }

    return new Response(
      "You are offline. Please reconnect to the internet.",
      {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=UTF-8",
        },
      }
    );
  }
}

// ========================================
// CACHE FIRST FOR STATIC FILES
// ========================================

async function loadStaticFile(request) {
  try {
    const cache = await caches.open(CACHE_NAME);

    const savedFile = await cache.match(request);

    if (savedFile) {
      return savedFile;
    }
  } catch {
    console.warn("Unable to read cached file");
  }

  const response = await fetch(request);

  if (response.ok && !response.redirected) {
    await saveToCache(request, response);
  }

  return response;
}

// ========================================
// SAVE FILE SAFELY
// ========================================

async function saveToCache(request, response) {
  const cacheControl =
    response.headers.get("Cache-Control") || "";

  // Avoid storing private responses
  if (/no-store|private/i.test(cacheControl)) {
    return;
  }

  try {
    const cache = await caches.open(CACHE_NAME);

    await cache.put(request, response.clone());
  } catch {
    // A cache failure should not break the app
    console.warn("Unable to save file in cache");
  }
}

// ========================================
// RECEIVE PUSH NOTIFICATIONS
// ========================================

self.addEventListener("push", (event) => {
  let payload = {};

  try {
    payload = event.data?.json() || {};
  } catch {
    console.warn("Invalid notification data");
  }

  const title = payload.title || "Krikbuzz Live";

  const options = {
    body:
      payload.body ||
      "A new match update is available.",

    icon: "/icons/icon-192.png",

    badge: "/icons/icon-96.png",

    tag: payload.tag,

    data: payload.data || {},

    vibrate: [200, 100, 200],
  };

  event.waitUntil(
    self.registration.showNotification(
      title,
      options
    )
  );
});

// ========================================
// HANDLE NOTIFICATION CLICK
// ========================================

self.addEventListener(
  "notificationclick",
  (event) => {
    event.notification.close();

    const data = event.notification.data || {};

    event.waitUntil(openMatchPage(data));
  }
);

// ========================================
// OPEN OR FOCUS MATCH PAGE
// ========================================

async function openMatchPage(data) {
  const matchUrl = new URL(
    "/",
    self.location.origin
  );

  if (data.matchId) {
    matchUrl.searchParams.set(
      "matchId",
      data.matchId
    );
  }

  const openTabs = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });

  for (const tab of openTabs) {
    const tabUrl = new URL(tab.url);

    if (tabUrl.origin !== self.location.origin) {
      continue;
    }

    if (tabUrl.href === matchUrl.href) {
      return tab.focus();
    }
  }

  return self.clients.openWindow(matchUrl.href);
}