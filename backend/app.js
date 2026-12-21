import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

// Import routes
import authRoutes from "./routes/authRoutes.js";

const app = express();

// ========================================
// SECURITY MIDDLEWARE
// ========================================

// Security headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ========================================
// BODY PARSERS
// ========================================

// Parse JSON request body
app.use(express.json({ limit: "100kb" }));

// Parse URL encoded data
app.use(
  express.urlencoded({
    extended: true,
    limit: "100kb",
  })
);

// ========================================
// REQUEST LOGGING
// ========================================

if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ========================================
// ROOT ROUTE
// ========================================

app.get("/", (req, res) => {
  res.status(200).json({
    message: "Krikbuzz Live API is running",
  });
});

// ========================================
// MANDATORY HEALTH CHECK API
// ========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

// ========================================
// M1 - AUTHENTICATION ROUTES
// ========================================

app.use("/api/auth", authRoutes);

// ========================================
// M2 - MATCH ROUTES (Upcoming)
// ========================================

// ========================================
// M4 - PREDICTION ROUTES (Upcoming)
// ========================================

// ========================================
// M5 - CHAT ROUTES (Upcoming)
// ========================================

// ========================================
// M6 - AI ROUTES (Upcoming)
// ========================================

// ========================================
// HANDLE UNDEFINED ROUTES
// ========================================

app.use((req, res) => {
  res.status(404).json({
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

  console.error(err.message);

  const statusCode = err.status || 500;

  res.status(statusCode).json({
    message:
      statusCode >= 500
        ? "Internal server error"
        : err.type === "entity.parse.failed"
          ? "Invalid JSON format"
          : err.message,
  });
});

export default app;