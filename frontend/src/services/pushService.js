import api from "./api";

// Check if the browser supports push notifications
export const isPushSupported = () => {
  return (
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
};

// Get the public VAPID key from backend
export const getPublicKey = async () => {
  const response = await api.get("/push/public-key", {
    skipAuth: true,
  });

  return response.data.publicKey;
};

// Convert VAPID key into a format accepted by the browser
export const convertPublicKey = (publicKey) => {
  const padding = "=".repeat((4 - (publicKey.length % 4)) % 4);

  const base64 = (publicKey + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const decodedKey = window.atob(base64);

  return Uint8Array.from(decodedKey, (char) =>
    char.charCodeAt(0)
  );
};

// Save browser subscription in the database
export const subscribeToNotifications = async (subscription) => {
  const response = await api.post("/push/subscribe", {
    subscription: subscription.toJSON(),
  });

  return response.data;
};

// Remove subscription from the database
export const unsubscribeFromNotifications = async (endpoint) => {
  const response = await api.post("/push/unsubscribe", {
    endpoint,
  });

  return response.data;
};