import "dotenv/config";

import http from "node:http";

import app from "./app.js";

import prisma from "./config/db.js";

// ========================================
// REDIS CONFIGURATION
// ========================================

import {
  initializeRedis,
  closeRedis,
} from "./config/redis.js";

// ========================================
// REDIS PUB/SUB SERVICE
// ========================================

import {
  closeRedisService,
} from "./services/redisService.js";

// ========================================
// WEBSOCKET SERVICE
// ========================================

import {
  initializeWebSocket,
  closeWebSocket,
} from "./services/socketService.js";

// ========================================
// CRICKET SIMULATOR
// ========================================

import {
  startSimulator,
  stopSimulator,
} from "./services/simulatorService.js";

// ========================================
// PREDICTION SERVICE
// ========================================

import {
  initializePredictionEvents,
} from "./services/predictionService.js";

// ========================================
// AI SERVICE
// ========================================

import {
  initializeAIEvents,
} from "./services/aiService.js";

// ========================================
// PUSH NOTIFICATION SERVICE
// ========================================

import {
  initializePushService,
} from "./services/pushService.js";

// ========================================
// RATE LIMIT SERVICE
// ========================================

import {
  closeRateLimiter,
} from "./services/rateLimitService.js";

// ========================================
// SERVER CONFIGURATION
// ========================================

const PORT = Number(process.env.PORT || 5000);

const NODE_ENV =
  process.env.NODE_ENV || "development";

const IS_PRODUCTION = NODE_ENV === "production";

const SHUTDOWN_TIMEOUT = 15000;

// Enable simulator only on designated instances
const SIMULATOR_ENABLED =
  (process.env.SIMULATOR_ENABLED ?? "true")
    .trim()
    .toLowerCase() === "true";

// ========================================
// CREATE HTTP SERVER
// ========================================

const server = http.createServer(app);

let isShuttingDown = false;

let webSocketInitialized = false;

// ========================================
// VALIDATE ENVIRONMENT VARIABLES
// ========================================

function validateEnvironment() {
  const requiredVariables = [
    "DATABASE_URL",
    "JWT_SECRET",
  ];

  // Require AI configuration in production

  if (IS_PRODUCTION) {
    requiredVariables.push(
      "CLIENT_URL",
      "AI_API_KEY",
      "AI_BASE_URL",
      "AI_MODEL"
    );
  }

  const missingVariables =
    requiredVariables.filter(
      (key) => !process.env[key]?.trim()
    );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing environment variables: ${
        missingVariables.join(", ")
      }`
    );
  }

  // Validate JWT secret length

  if (process.env.JWT_SECRET.length < 32) {
    throw new Error(
      "JWT_SECRET must contain at least 32 characters"
    );
  }

  // Validate server port

  if (
    !Number.isInteger(PORT) ||
    PORT < 1 ||
    PORT > 65535
  ) {
    throw new Error("Invalid server port");
  }

  console.log(
    "Environment variables validated"
  );
}

// ========================================
// CONNECT POSTGRESQL DATABASE
// ========================================

async function connectDatabase() {
  await prisma.$connect();

  // Verify database connectivity

  await prisma.$queryRaw`SELECT 1`;

  console.log(
    "PostgreSQL connected successfully"
  );
}

// ========================================
// START HTTP SERVER
// ========================================

function listenServer() {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      reject(error);
    };

    server.once("error", onError);

    server.listen(PORT, "0.0.0.0", () => {
      server.off("error", onError);

      resolve();
    });
  });
}

// ========================================
// INITIALIZE BACKEND APPLICATION
// ========================================

async function startServer() {
  try {
    console.log("----------------------------------------");
    console.log("Starting Krikbuzz Live Backend");
    console.log("----------------------------------------");

    // STEP 1 - Validate environment

    validateEnvironment();

    // STEP 2 - Connect PostgreSQL

    await connectDatabase();

    // STEP 3 - Initialize Redis

    await initializeRedis();

    // STEP 4 - Initialize WebSocket
    // and Redis Pub/Sub

    await initializeWebSocket(server);

    webSocketInitialized = true;

    // STEP 5 - Initialize prediction events

    initializePredictionEvents();

    // STEP 6 - Initialize AI events

    initializeAIEvents();

    // STEP 7 - Initialize push notifications

    initializePushService();

// STEP 8 - Start HTTP server
// Confirm port availability before simulation

await listenServer();

// STEP 9 - Start simulator on designated instance

if (SIMULATOR_ENABLED) {
  await startSimulator();

  console.log(
    "[Simulator] Automatic simulation enabled"
  );
} else {
  console.log(
    "[Simulator] Automatic simulation disabled"
  );

  console.log(
    "[Simulator] Receiving live events via Redis"
  );
}

    // Handle runtime server errors

    server.on("error", (error) => {
      console.error(
        "HTTP server error:",
        error.message
      );

      void gracefulShutdown(
        "HTTP_SERVER_ERROR",
        1
      );
    });

    console.log("----------------------------------------");

    console.log("Krikbuzz Live Backend Started");

    console.log(`Environment: ${NODE_ENV}`);

    console.log(`Server Port: ${PORT}`);

    console.log(
      `API URL: http://localhost:${PORT}`
    );

    console.log(
      `Health: http://localhost:${PORT}/api/health`
    );

    console.log(
      `Matches: http://localhost:${PORT}/api/matches`
    );

    console.log(
      `WebSocket: ws://localhost:${PORT}/ws?matchId=demo&since=0`
    );

    console.log("----------------------------------------");

  } catch (error) {
    console.error(
      "Backend startup failed:",
      error.message
    );

    await gracefulShutdown(
      "STARTUP_FAILURE",
      1
    );
  }
}

// ========================================
// CLOSE HTTP SERVER
// ========================================

async function closeHttpServer() {
  if (!server.listening) {
    return;
  }

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      console.log("HTTP server closed");

      resolve();
    });

    server.closeIdleConnections();
  });
}

// ========================================
// GRACEFUL SHUTDOWN
// ========================================

async function gracefulShutdown(
  signal,
  exitCode = 0
) {
  // Prevent duplicate shutdown

  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log("----------------------------------------");

  console.log(
    `Shutdown initiated: ${signal}`
  );

  console.log("----------------------------------------");

  // Force shutdown if cleanup takes too long

  const forceShutdownTimer = setTimeout(() => {
    console.error(
      "Graceful shutdown timed out"
    );

    process.exit(1);

  }, SHUTDOWN_TIMEOUT);

  forceShutdownTimer.unref();

  try {
    // Stop automatic delivery generation

    stopSimulator();

    // Stop accepting new HTTP requests

    const httpShutdown = closeHttpServer();

    // Close WebSocket connections

    if (webSocketInitialized) {
      closeWebSocket();
    }

    // Wait for active HTTP requests

    await httpShutdown;

    // Stop local rate limiter

    closeRateLimiter();

    // Close Redis Pub/Sub subscription

    await closeRedisService();

    // Close Redis connections

    await closeRedis();

    // Disconnect PostgreSQL

    await prisma.$disconnect();

    console.log(
      "PostgreSQL disconnected"
    );

    console.log("----------------------------------------");

    console.log(
      "Backend shutdown completed"
    );

    console.log("----------------------------------------");

  } catch (error) {
    console.error(
      "Shutdown error:",
      error.message
    );

    exitCode = 1;

  } finally {
    clearTimeout(forceShutdownTimer);

    process.exit(exitCode);
  }
}

// ========================================
// HANDLE CTRL + C
// ========================================

process.on("SIGINT", () => {
  void gracefulShutdown("SIGINT");
});

// ========================================
// HANDLE SERVER TERMINATION
// ========================================

process.on("SIGTERM", () => {
  void gracefulShutdown("SIGTERM");
});

// ========================================
// HANDLE UNHANDLED PROMISE REJECTIONS
// ========================================

process.on("unhandledRejection", (reason) => {
  console.error(
    "Unhandled Promise Rejection:",
    reason instanceof Error
      ? reason.message
      : "Unknown error"
  );

  void gracefulShutdown(
    "UNHANDLED_REJECTION",
    1
  );
});

// ========================================
// START APPLICATION
// ========================================

void startServer();