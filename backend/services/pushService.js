import "dotenv/config";

import * as webpush from "web-push";

import prisma from "../config/db.js";

import {
  simulatorEvents,
} from "./simulatorService.js";

// ========================================
// VAPID CONFIGURATION
// ========================================

const VAPID_PUBLIC_KEY =
  process.env.VAPID_PUBLIC_KEY;

const VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY;

const VAPID_SUBJECT =
  process.env.VAPID_SUBJECT;

// ========================================
// PUSH NOTIFICATION CONFIGURATION
// ========================================

const NOTIFICATION_TTL = 60;

const NOTIFICATION_TIMEOUT = 10000;

const BATCH_SIZE = 20;

let pushInitialized = false;

// ========================================
// ALLOWED PUSH SERVICE HOSTS
// ========================================

const allowedPushHosts = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

// ========================================
// CHECK VAPID CONFIGURATION
// ========================================

export const isPushConfigured = Boolean(
  VAPID_PUBLIC_KEY &&
  VAPID_PRIVATE_KEY &&
  VAPID_SUBJECT
);

// ========================================
// CREATE CUSTOM ERROR
// ========================================

function createError(message, status) {
  const error = new Error(message);

  error.status = status;

  return error;
}

// ========================================
// VALIDATE PUSH ENDPOINT
// ========================================

function validateEndpoint(endpoint) {
  if (
    typeof endpoint !== "string" ||
    endpoint.length > 4096
  ) {
    throw createError(
      "Invalid push endpoint",
      400
    );
  }

  let url;

  try {
    url = new URL(endpoint);
  } catch {
    throw createError(
      "Invalid push endpoint URL",
      400
    );
  }

  const allowedHost =
    allowedPushHosts.has(url.hostname) ||
    url.hostname.endsWith(".notify.windows.com") ||
    url.hostname.endsWith(".push.apple.com");

  if (
    url.protocol !== "https:" ||
    !allowedHost ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  ) {
    throw createError(
      "Unsupported push service endpoint",
      400
    );
  }

  return url.href;
}

// ========================================
// VALIDATE SUBSCRIPTION
// ========================================

function validateSubscription(subscription) {
  if (
    !subscription ||
    typeof subscription !== "object"
  ) {
    throw createError(
      "Push subscription is required",
      400
    );
  }

  const { endpoint, keys } = subscription;

  const validEndpoint = validateEndpoint(
    endpoint
  );

  if (
    !keys ||
    typeof keys.p256dh !== "string" ||
    typeof keys.auth !== "string"
  ) {
    throw createError(
      "Invalid subscription keys",
      400
    );
  }

  const base64UrlPattern =
    /^[A-Za-z0-9_-]+={0,2}$/;

  if (
    keys.p256dh.length > 100 ||
    keys.auth.length > 30 ||
    !base64UrlPattern.test(keys.p256dh) ||
    !base64UrlPattern.test(keys.auth)
  ) {
    throw createError(
      "Invalid subscription key format",
      400
    );
  }

  const publicKey = Buffer.from(
    keys.p256dh,
    "base64url"
  );

  const authKey = Buffer.from(
    keys.auth,
    "base64url"
  );

  if (
    publicKey.length !== 65 ||
    publicKey[0] !== 4 ||
    authKey.length !== 16
  ) {
    throw createError(
      "Invalid subscription key length",
      400
    );
  }

  return {
    endpoint: validEndpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
  };
}

// ========================================
// GET VAPID PUBLIC KEY
// ========================================

export function getVapidPublicKey() {
  if (!isPushConfigured || !pushInitialized) {
    throw createError(
      "Push notifications are unavailable",
      503
    );
  }

  return VAPID_PUBLIC_KEY;
}

// ========================================
// SAVE USER PUSH SUBSCRIPTION
// ========================================

export async function subscribeUser(
  userId,
  subscription
) {
  if (!userId) {
    throw createError(
      "Authentication required",
      401
    );
  }

  if (!isPushConfigured || !pushInitialized) {
    throw createError(
      "Push notifications are unavailable",
      503
    );
  }

  const {
    endpoint,
    p256dh,
    auth,
  } = validateSubscription(subscription);

  try {
    const savedSubscription =
      await prisma.pushSubscription.upsert({
        where: {
          endpoint,
        },

        update: {},

        create: {
          userId,
          endpoint,
          p256dh,
          auth,
        },
      });

    // Prevent subscription ownership changes
    // through another user's request

    if (savedSubscription.userId !== userId) {
      throw createError(
        "Subscription belongs to another account",
        409
      );
    }

    // Refresh subscription keys

    await prisma.pushSubscription.updateMany({
      where: {
        id: savedSubscription.id,
        userId,
      },

      data: {
        p256dh,
        auth,
      },
    });

    return {
      id: savedSubscription.id,
      subscribed: true,
      createdAt: savedSubscription.createdAt,
    };

  } catch (error) {
    if (error.code === "P2002") {
      throw createError(
        "Subscription already exists",
        409
      );
    }

    throw error;
  }
}

// ========================================
// REMOVE USER PUSH SUBSCRIPTION
// ========================================

export async function unsubscribeUser(
  userId,
  endpoint
) {
  if (!userId) {
    throw createError(
      "Authentication required",
      401
    );
  }

  const validEndpoint = validateEndpoint(
    endpoint
  );

  await prisma.pushSubscription.deleteMany({
    where: {
      userId,
      endpoint: validEndpoint,
    },
  });

  return {
    subscribed: false,
  };
}

// ========================================
// SEND NOTIFICATION TO ONE SUBSCRIBER
// ========================================

async function sendNotification(
  subscription,
  payload
) {
  try {
    const endpoint = validateEndpoint(
      subscription.endpoint
    );

    const pushSubscription = {
      endpoint,

      keys: {
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      },
    };

    await webpush.sendNotification(
      pushSubscription,

      JSON.stringify(payload),

      {
        TTL: NOTIFICATION_TTL,

        timeout: NOTIFICATION_TIMEOUT,

        urgency: "high",
      }
    );

    return true;

  } catch (error) {
    // Remove expired subscriptions

    if (
      error.statusCode === 404 ||
      error.statusCode === 410
    ) {
      await prisma.pushSubscription.deleteMany({
        where: {
          id: subscription.id,
        },
      });

      return false;
    }

    console.error(
      "Push notification failed:",
      error.statusCode || "Delivery error"
    );

    return false;
  }
}

// ========================================
// SEND WICKET NOTIFICATION
// ========================================

export async function sendWicketNotification(
  ball
) {
  if (
    !isPushConfigured ||
    !pushInitialized ||
    !ball.wicket
  ) {
    return;
  }

  // Determine batting team

  const battingTeam =
    ball.innings === 1
      ? "India"
      : "Australia";

  // Create notification payload

  const payload = {
    title: "🏏 WICKET! - Krikbuzz Live",

    body:
      `${ball.batter} is OUT! ` +
      `${battingTeam} ` +
      `${ball.score.runs}/` +
      `${ball.score.wickets} ` +
      `after ${ball.score.overs} overs.`,

    tag: `wicket-${ball.matchId}-${ball.seq}`,

    data: {
      matchId: ball.matchId,

      seq: ball.seq,

      type: "wicket",

      url: "/",
    },
  };

  let cursor;

  let delivered = 0;

  // Process subscribers in batches

  while (true) {
    const subscriptions =
      await prisma.pushSubscription.findMany({
        take: BATCH_SIZE,

        orderBy: {
          id: "asc",
        },

        ...(cursor
          ? {
              where: {
                id: {
                  gt: cursor,
                },
              },
            }
          : {}),
      });

    if (subscriptions.length === 0) {
      break;
    }

    const results = await Promise.allSettled(
      subscriptions.map((subscription) =>
        sendNotification(
          subscription,
          payload
        )
      )
    );

    delivered += results.filter(
      (result) =>
        result.status === "fulfilled" &&
        result.value === true
    ).length;

    cursor = subscriptions.at(-1).id;

    if (subscriptions.length < BATCH_SIZE) {
      break;
    }
  }

  if (process.env.NODE_ENV === "development") {
    console.log(
      `[Push] ${delivered} notifications ` +
      `accepted by push services`
    );
  }
}

// ========================================
// INITIALIZE PUSH NOTIFICATION SERVICE
// ========================================

export function initializePushService() {
  if (pushInitialized) {
    return true;
  }

  if (!isPushConfigured) {
    console.warn(
      "[Push] VAPID configuration missing. " +
      "Push notifications disabled."
    );

    return false;
  }

  // Configure VAPID authentication

  webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );

  // Listen for wicket events

  simulatorEvents.on("wicket", (ball) => {
    sendWicketNotification(ball).catch(
      (error) => {
        console.error(
          "Wicket notification error:",
          error.message
        );
      }
    );
  });

  pushInitialized = true;

  console.log(
    "Push notification service initialized"
  );

  return true;
}