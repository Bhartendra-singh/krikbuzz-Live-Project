import { randomUUID } from "node:crypto";

import {
  redisClient,
  isRedisConfigured,
} from "../config/redis.js";

// ========================================
// RATE LIMIT CONFIGURATION
// ========================================

const CHAT_LIMIT = 5;

const CHAT_WINDOW = 10000;

const AI_LIMIT = 15;

const AI_WINDOW = 60000;

// ========================================
// LOCAL RATE LIMIT STORAGE
// ========================================

const localRequests = new Map();

// ========================================
// REDIS SLIDING WINDOW LUA SCRIPT
// ========================================

const SLIDING_WINDOW_SCRIPT = `
  local key = KEYS[1]

  local window = tonumber(ARGV[1])

  local limit = tonumber(ARGV[2])

  local requestId = ARGV[3]

  -- Get Redis server time

  local time = redis.call("TIME")

  local now =
    tonumber(time[1]) * 1000 +
    math.floor(tonumber(time[2]) / 1000)

  local windowStart = now - window

  -- Remove expired requests

  redis.call(
    "ZREMRANGEBYSCORE",
    key,
    "-inf",
    windowStart
  )

  -- Count current requests

  local count = redis.call(
    "ZCARD",
    key
  )

  -- Check whether limit is exceeded

  if count >= limit then

    local oldest = redis.call(
      "ZRANGE",
      key,
      0,
      0,
      "WITHSCORES"
    )

    local retryAfter = math.ceil(
      (
        tonumber(oldest[2]) +
        window -
        now
      ) / 1000
    )

    return {
      0,
      0,
      math.max(1, retryAfter)
    }

  end

  -- Save current request

  redis.call(
    "ZADD",
    key,
    now,
    requestId
  )

  -- Automatically expire inactive keys

  redis.call(
    "PEXPIRE",
    key,
    window
  )

  return {
    1,
    limit - count - 1,
    0
  }
`;

// ========================================
// CREATE RATE LIMIT ERROR
// ========================================

function createRateLimitError(
  message,
  retryAfter
) {
  const error = new Error(message);

  error.status = 429;

  error.retryAfter = retryAfter;

  return error;
}

// ========================================
// LOCAL SLIDING WINDOW RATE LIMITER
// ========================================

function checkLocalRateLimit(
  key,
  limit,
  windowMs
) {
  const now = Date.now();

  const windowStart = now - windowMs;

  const existing = localRequests.get(key);

  const timestamps = existing?.timestamps ?? [];

  // Remove expired requests

  const recentRequests = timestamps.filter(
    (timestamp) => timestamp > windowStart
  );

  // Check request limit

  if (recentRequests.length >= limit) {
    const retryAfter = Math.ceil(
      (
        recentRequests[0] +
        windowMs -
        now
      ) / 1000
    );

    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.max(1, retryAfter),
    };
  }

  // Register current request

  recentRequests.push(now);

  localRequests.set(key, {
    timestamps: recentRequests,
    expiresAt: now + windowMs,
  });

  return {
    allowed: true,

    remaining:
      limit - recentRequests.length,

    retryAfter: 0,
  };
}

// ========================================
// REDIS DISTRIBUTED RATE LIMITER
// ========================================

async function checkRedisRateLimit(
  key,
  limit,
  windowMs
) {
  if (
    !redisClient ||
    redisClient.status !== "ready"
  ) {
    throw new Error(
      "Redis rate limiter is unavailable"
    );
  }

  const requestId = randomUUID();

  const result = await redisClient.eval(
    SLIDING_WINDOW_SCRIPT,

    1,

    key,

    String(windowMs),

    String(limit),

    requestId
  );

  if (
    !Array.isArray(result) ||
    result.length !== 3
  ) {
    throw new Error(
      "Invalid Redis rate limit response"
    );
  }

  return {
    allowed: Number(result[0]) === 1,

    remaining: Number(result[1]),

    retryAfter: Number(result[2]),
  };
}

// ========================================
// COMMON RATE LIMIT FUNCTION
// ========================================

async function checkRateLimit(
  key,
  limit,
  windowMs
) {
  // Single-server development mode

  if (!isRedisConfigured) {
    return checkLocalRateLimit(
      key,
      limit,
      windowMs
    );
  }

  // Distributed Redis mode

  try {
    return await checkRedisRateLimit(
      key,
      limit,
      windowMs
    );

  } catch (error) {
    console.error(
      "Rate limiter error:",
      error.message
    );

    const serviceError = new Error(
      "Rate limiting temporarily unavailable"
    );

    serviceError.status = 503;

    throw serviceError;
  }
}

// ========================================
// M5 - CHAT RATE LIMITER
// 5 MESSAGES PER 10 SECONDS
// ========================================

export async function checkChatRateLimit(
  userId
) {
  if (!userId) {
    const error = new Error(
      "Authentication required"
    );

    error.status = 401;

    throw error;
  }

  const key = `krikbuzz:rate:chat:${userId}`;

  const result = await checkRateLimit(
    key,
    CHAT_LIMIT,
    CHAT_WINDOW
  );

  if (!result.allowed) {
    throw createRateLimitError(
      "Maximum 5 messages allowed per 10 seconds",
      result.retryAfter
    );
  }

  return result;
}

// ========================================
// M6 - AI RATE LIMITER
// 15 QUESTIONS PER MINUTE
// ========================================

export async function checkAIRateLimit(
  userId
) {
  if (!userId) {
    const error = new Error(
      "Authentication required"
    );

    error.status = 401;

    throw error;
  }

  const key = `krikbuzz:rate:ai:${userId}`;

  const result = await checkRateLimit(
    key,
    AI_LIMIT,
    AI_WINDOW
  );

  if (!result.allowed) {
    throw createRateLimitError(
      "Maximum 15 AI requests allowed per minute",
      result.retryAfter
    );
  }

  return result;
}

// ========================================
// CLEANUP LOCAL RATE LIMIT MEMORY
// ========================================

const cleanupTimer = setInterval(() => {
  const now = Date.now();

  for (const [key, value] of localRequests) {
    if (value.expiresAt <= now) {
      localRequests.delete(key);
    }
  }
}, 30000);

cleanupTimer.unref();

// ========================================
// STOP CLEANUP TIMER
// ========================================

export function closeRateLimiter() {
  clearInterval(cleanupTimer);

  localRequests.clear();
}