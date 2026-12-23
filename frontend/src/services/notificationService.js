import {
  isPushSupported,
  getPublicKey,
  convertPublicKey,
  subscribeToNotifications,
  unsubscribeFromNotifications,
} from "./pushService";

// Register service worker
export const registerServiceWorker = async () => {
  if (!("serviceWorker" in navigator)) {
    return null;
  }

  const registration = await navigator.serviceWorker.register(
    "/sw.js"
  );

  return registration;
};

// Check notification permission
export const getNotificationPermission = () => {
  if (!isPushSupported()) {
    return "unsupported";
  }

  return Notification.permission;
};

// Get existing browser subscription
export const getCurrentSubscription = async () => {
  if (!isPushSupported()) {
    return null;
  }

  const registration =
    await navigator.serviceWorker.getRegistration();

  if (!registration) {
    return null;
  }

  return registration.pushManager.getSubscription();
};

// Enable push notifications
export const enableNotifications = async () => {
  if (!isPushSupported()) {
    throw new Error(
      "Push notifications are not supported on this browser."
    );
  }

  // Ask user for notification permission
  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  await registerServiceWorker();

  const registration = await navigator.serviceWorker.ready;

  // Check whether a subscription already exists
  let subscription =
    await registration.pushManager.getSubscription();

  if (!subscription) {
    const publicKey = await getPublicKey();

    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: convertPublicKey(publicKey),
    });
  }

  // Save subscription in backend
  const result = await subscribeToNotifications(subscription);

  return result;
};

// Disable push notifications
export const disableNotifications = async () => {
  const subscription = await getCurrentSubscription();

  if (!subscription) {
    return {
      subscribed: false,
    };
  }

  // Remove subscription from backend
  const result = await unsubscribeFromNotifications(
    subscription.endpoint
  );

  // Remove subscription from browser
  await subscription.unsubscribe();

  return result;
};

// Check if browser has an active subscription
export const hasBrowserSubscription = async () => {
  const subscription = await getCurrentSubscription();

  return Boolean(subscription);
};