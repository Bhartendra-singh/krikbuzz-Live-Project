import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

// ========================================
// IMPORT ROUTES
// ========================================

import authRoutes from "./routes/authRoutes.js";

import matchRoutes from "./routes/matchRoutes.js";

import predictionRoutes from "./routes/predictionRoutes.js";

import chatRoutes from "./routes/chatRoutes.js";

import aiRoutes from "./routes/aiRoutes.js";

import pushRoutes from "./routes/pushRoutes.js";

// ========================================
// INITIALIZE EXPRESS APPLICATION
// ========================================

const app = express();

// Disable Express identification

app.disable("x-powered-by");

// Disable automatic ETag generation

app.disable("etag");

// ========================================
// SECURITY MIDDLEWARE
// ========================================

app.use(helmet());

// ========================================
// CORS CONFIGURATION
// ========================================

app.use(
  cors({
    origin:
      process.env.CLIENT_URL ||
      "http://localhost:5173",

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],

    exposedHeaders: [
      "Retry-After",
      "X-RateLimit-Remaining",
    ],
  })
);

// ========================================
// BODY PARSERS
// ========================================

app.use(
  express.json({
    limit: "100kb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "100kb",
  })
);

// ========================================
// HTTP REQUEST LOGGING
// ========================================

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ========================================
// PREVENT STALE API RESPONSES
// ========================================

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");

  next();
});

// ========================================
// ROOT ENDPOINT
// ========================================

app.get("/", (req, res) => {
  res.status(200).json({
    message: "Krikbuzz Live API is running",
    version: "1.0.0",
  });
});

// ========================================
// MANDATORY HEALTH CHECK ENDPOINT
// GET /api/health
// ========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

// ========================================
// M1 - AUTHENTICATION AND AUTHORIZATION
// ========================================

app.use("/api/auth", authRoutes);

// ========================================
// M2 - MATCHES AND LIVE SCOREBOARD
// M3 - BALL HISTORY AND REPLAY
// ========================================

app.use("/api/matches", matchRoutes);

// ========================================
// M4 - PREDICTIONS AND LEADERBOARD
// ========================================

app.use("/api/matches", predictionRoutes);

// ========================================
// M5 - REAL-TIME FAN CHAT
// ========================================

app.use("/api/matches", chatRoutes);

// ========================================
// M6 - AI ASK THE MATCH
// ========================================

app.use("/api/matches", aiRoutes);

// ========================================
// BONUS - PUSH NOTIFICATIONS
// ========================================

app.use("/api/push", pushRoutes);

// ========================================
// HANDLE UNDEFINED ROUTES
// ========================================

app.use((req, res) => {
  return res.status(404).json({
    message: "Route not found",
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // Development error logging

  if (process.env.NODE_ENV === "development") {
    console.error(
      `[Error] ${req.method} ${req.path}`
    );

    console.error(err.message);
  }

  // --------------------------------------
  // INVALID JSON FORMAT
  // --------------------------------------

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON format",
    });
  }

  // --------------------------------------
  // REQUEST BODY TOO LARGE
  // --------------------------------------

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      message: "Request body too large",
    });
  }

  // --------------------------------------
  // PRISMA UNIQUE CONSTRAINT ERROR
  // --------------------------------------

  if (err.code === "P2002") {
    return res.status(409).json({
      message: "Record already exists",
    });
  }

  // --------------------------------------
  // PRISMA RECORD NOT FOUND
  // --------------------------------------

  if (err.code === "P2025") {
    return res.status(404).json({
      message: "Record not found",
    });
  }

  // --------------------------------------
  // PRISMA FOREIGN KEY ERROR
  // --------------------------------------

  if (err.code === "P2003") {
    return res.status(409).json({
      message: "Invalid record reference",
    });
  }

  // --------------------------------------
  // RATE LIMIT ERROR
  // --------------------------------------

  if (err.status === 429) {
    if (err.retryAfter) {
      res.set(
        "Retry-After",
        String(err.retryAfter)
      );
    }

    return res.status(429).json({
      message: err.message || "Too many requests",
    });
  }

  // --------------------------------------
  // SERVICE UNAVAILABLE
  // --------------------------------------

  if (err.status === 503) {
    return res.status(503).json({
      message: "Service temporarily unavailable",
    });
  }

  // --------------------------------------
  // OTHER APPLICATION ERRORS
  // --------------------------------------

  const statusCode =
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;

  return res.status(statusCode).json({
    message:
      statusCode >= 500
        ? "Internal server error"
        : err.message || "Request failed",
  });
});

// ========================================
// EXPORT EXPRESS APPLICATION
// ========================================

export default app;