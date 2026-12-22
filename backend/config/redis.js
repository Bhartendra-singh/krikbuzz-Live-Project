import "dotenv/config";
import Redis from "ioredis";

// ========================================
// REDIS CONFIGURATION
// ========================================

const REDIS_URL = process.env.REDIS_URL;

export const isRedisConfigured = Boolean(
  REDIS_URL
);

// ========================================
// REDIS CHANNELS
// ========================================

export const REDIS_CHANNELS = {
  MATCH_EVENTS: "krikbuzz:match:events",
};

// ========================================
// CONNECTION OPTIONS
// ========================================

const redisOptions = {
  lazyConnect: true,

  enableReadyCheck: true,

  enableOfflineQueue: false,

  maxRetriesPerRequest: 2,

  connectTimeout: 10000,

  keepAlive: 30000,

  retryStrategy(times) {
    return Math.min(times * 500, 5000);
  },
};

// ========================================
// CREATE REDIS CLIENT
// ========================================

function createRedisClient(name) {
  if (!isRedisConfigured) {
    return null;
  }

  const client = new Redis(
    REDIS_URL,
    redisOptions
  );

  client.on("connect", () => {
    console.log(`[Redis] ${name} connected`);
  });

  client.on("ready", () => {
    console.log(`[Redis] ${name} ready`);
  });

  client.on("error", (error) => {
    console.error(
      `[Redis] ${name} error:`,
      error.message
    );
  });

  client.on("reconnecting", (delay) => {
    console.log(
      `[Redis] ${name} reconnecting in ${delay}ms`
    );
  });

  client.on("close", () => {
    console.log(
      `[Redis] ${name} connection closed`
    );
  });

  return client;
}

// ========================================
// REDIS CLIENTS
// ========================================

export const redisClient =
  createRedisClient("Client");

export const redisPublisher =
  createRedisClient("Publisher");

export const redisSubscriber =
  createRedisClient("Subscriber");

// ========================================
// INITIALIZE REDIS
// ========================================

export async function initializeRedis() {
  if (!isRedisConfigured) {
    console.warn(
      "[Redis] Running in single-server mode"
    );

    return false;
  }

  const clients = [
    redisClient,
    redisPublisher,
    redisSubscriber,
  ];

  try {
    await Promise.all(
      clients.map(async (client) => {
        if (client.status === "wait") {
          await client.connect();
        }
      })
    );

    if (!isRedisReady()) {
      throw new Error("Redis is not ready");
    }

    console.log("Redis initialized successfully");

    return true;

  } catch (error) {
    console.error(
      "Redis initialization failed:",
      error.message
    );

    throw error;
  }
}

// ========================================
// CHECK REDIS STATUS
// ========================================

export function isRedisReady() {
  return Boolean(
    redisClient?.status === "ready" &&
    redisPublisher?.status === "ready" &&
    redisSubscriber?.status === "ready"
  );
}

// ========================================
// REDIS HEALTH CHECK
// ========================================

export async function checkRedisHealth() {
  if (!redisClient) {
    return {
      configured: false,
      connected: false,
    };
  }

  try {
    const response = await redisClient.ping();

    return {
      configured: true,
      connected:
        response === "PONG" && isRedisReady(),
    };

  } catch {
    return {
      configured: true,
      connected: false,
    };
  }
}

// ========================================
// GRACEFUL SHUTDOWN
// ========================================

export async function closeRedis() {
  const clients = [
    redisClient,
    redisPublisher,
    redisSubscriber,
  ];

  await Promise.allSettled(
    clients.map(async (client) => {
      if (!client) return;

      if (client.status === "ready") {
        try {
          await client.quit();
        } catch {
          client.disconnect();
        }
      } else {
        client.disconnect();
      }
    })
  );

  console.log("Redis connections closed");
}