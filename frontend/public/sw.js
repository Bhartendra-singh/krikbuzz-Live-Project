// Activate the new service worker
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

// Start controlling open application tabs
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Receive push notifications from the backend
self.addEventListener("push", (event) => {
  let payload = {};

  try {
    payload = event.data?.json() || {};
  } catch {
    console.warn("Invalid notification data");
  }

  const title = payload.title || "Krikbuzz Live";

  const options = {
    body: payload.body || "A new match update is available.",
    tag: payload.tag,
    data: payload.data || {},
    vibrate: [200, 100, 200],
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Handle notification click
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};

  event.waitUntil(openMatchPage(data));
});

// Open the match page or focus an existing tab
async function openMatchPage(data) {
  const matchUrl = new URL("/", self.location.origin);

  if (data.matchId) {
    matchUrl.searchParams.set("matchId", data.matchId);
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