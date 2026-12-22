import { randomUUID } from "node:crypto";

import {
  redisPublisher,
  redisSubscriber,
  REDIS_CHANNELS,
  isRedisConfigured,
} from "../config/redis.js";

// ========================================
// UNIQUE SERVER INSTANCE ID
// ========================================

export const INSTANCE_ID = randomUUID();

// ========================================
// REDIS SERVICE STATE
// ========================================

let isSubscribed = false;

let subscriptionPromise = null;

let eventHandler = null;

// ========================================
// DUPLICATE EVENT PREVENTION
// ========================================

const processedEvents = new Set();

const MAX_PROCESSED_EVENTS = 5000;

// ========================================
// STORE PROCESSED EVENT ID
// ========================================

function rememberEvent(eventId) {
  if (processedEvents.size >= MAX_PROCESSED_EVENTS) {
    const oldestEvent =
      processedEvents.values().next().value;

    processedEvents.delete(oldestEvent);
  }

  processedEvents.add(eventId);
}

// ========================================
// VALIDATE REDIS EVENT
// ========================================

function isValidEvent(event) {
  return Boolean(
    event &&
    typeof event === "object" &&
    typeof event.type === "string" &&
    typeof event.matchId === "string"
  );
}

// ========================================
// PUBLISH EVENT TO REDIS
// ========================================

export async function publishEvent(event) {
  // Single-server mode

  if (
    !isRedisConfigured ||
    !redisPublisher
  ) {
    return false;
  }

  // Validate event structure

  if (!isValidEvent(event)) {
    console.warn(
      "[Redis] Invalid event structure"
    );

    return false;
  }

  // Check publisher connection

  if (redisPublisher.status !== "ready") {
    console.warn(
      "[Redis] Publisher is not ready"
    );

    return false;
  }

  try {
    // Create unique event envelope

    const payload = {
      eventId: randomUUID(),

      instanceId: INSTANCE_ID,

      timestamp: Date.now(),

      event,
    };

    // Publish event to Redis channel

    await redisPublisher.publish(
      REDIS_CHANNELS.MATCH_EVENTS,
      JSON.stringify(payload)
    );

    return true;

  } catch (error) {
    console.error(
      "[Redis] Publish failed:",
      error.message
    );

    return false;
  }
}

// ========================================
// HANDLE INCOMING REDIS MESSAGE
// ========================================

function handleRedisMessage(channel, message) {
  try {
    // Verify channel

    if (channel !== REDIS_CHANNELS.MATCH_EVENTS) {
      return;
    }

    // Convert JSON string into object

    const payload = JSON.parse(message);

    const {
      eventId,
      instanceId,
      event,
    } = payload;

    // Validate payload

    if (
      typeof eventId !== "string" ||
      typeof instanceId !== "string" ||
      !isValidEvent(event)
    ) {
      return;
    }

    // Ignore events published by this server

    if (instanceId === INSTANCE_ID) {
      return;
    }

    // Prevent duplicate event processing

    if (processedEvents.has(eventId)) {
      return;
    }

    // Store processed event ID

    rememberEvent(eventId);

    // Forward event to local WebSocket clients

    if (typeof eventHandler === "function") {
      eventHandler(event);
    }

  } catch (error) {
    console.error(
      "[Redis] Message processing error:",
      error.message
    );
  }
}

// ========================================
// INITIALIZE REDIS SUBSCRIPTION
// ========================================

export async function initializeRedisService(
  handler
) {
  if (
    !isRedisConfigured ||
    !redisSubscriber
  ) {
    console.log(
      "[Redis] Pub/Sub disabled. " +
      "Running in single-server mode."
    );

    return false;
  }

  if (typeof handler !== "function") {
    throw new Error(
      "Redis event handler must be a function"
    );
  }

  eventHandler = handler;

  // Prevent duplicate subscriptions

  if (isSubscribed) {
    return true;
  }

  if (subscriptionPromise) {
    return subscriptionPromise;
  }

  subscriptionPromise = (async () => {
    try {
      // Register incoming message listener

      redisSubscriber.on(
        "message",
        handleRedisMessage
      );

      // Subscribe to match events

      await redisSubscriber.subscribe(
        REDIS_CHANNELS.MATCH_EVENTS
      );

      isSubscribed = true;

      console.log(
        "[Redis] Pub/Sub initialized"
      );

      console.log(
        `[Redis] Instance ID: ${INSTANCE_ID}`
      );

      console.log(
        `[Redis] Subscribed to ${REDIS_CHANNELS.MATCH_EVENTS}`
      );

      return true;

    } catch (error) {
      redisSubscriber.off(
        "message",
        handleRedisMessage
      );

      isSubscribed = false;

      console.error(
        "[Redis] Subscription failed:",
        error.message
      );

      throw error;

    } finally {
      subscriptionPromise = null;
    }
  })();

  return subscriptionPromise;
}

// ========================================
// GET REDIS SERVICE STATUS
// ========================================

export function getRedisServiceStatus() {
  return {
    instanceId: INSTANCE_ID,

    configured: isRedisConfigured,

    subscribed:
      isSubscribed &&
      redisSubscriber?.status === "ready",

    publisherReady:
      redisPublisher?.status === "ready",

    subscriberReady:
      redisSubscriber?.status === "ready",

    processedEvents: processedEvents.size,
  };
}

// ========================================
// CLOSE REDIS SUBSCRIPTION
// ========================================

export async function closeRedisService() {
  if (!redisSubscriber) {
    return;
  }

  try {
    if (
      isSubscribed &&
      redisSubscriber.status === "ready"
    ) {
      await redisSubscriber.unsubscribe(
        REDIS_CHANNELS.MATCH_EVENTS
      );
    }

    console.log(
      "[Redis] Pub/Sub subscription closed"
    );

  } catch (error) {
    console.error(
      "[Redis] Unsubscribe error:",
      error.message
    );

  } finally {
    redisSubscriber.off(
      "message",
      handleRedisMessage
    );

    isSubscribed = false;

    eventHandler = null;

    processedEvents.clear();
  }
}