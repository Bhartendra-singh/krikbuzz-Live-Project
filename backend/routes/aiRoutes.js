import express from "express";

import {
  rateLimit,
} from "express-rate-limit";

import {
  askMatchQuestion,
} from "../controllers/aiController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ========================================
// AI REQUEST RATE LIMITER
// ========================================

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,

  limit: 15,

  standardHeaders: true,

  legacyHeaders: false,

  // Apply rate limit per authenticated user

  keyGenerator: (req) => {
    return req.user.id;
  },

  message: {
    message:
      "Too many AI requests. Please try again later.",
  },
});

// ========================================
// M6 - ASK THE MATCH
// POST /api/matches/:id/ask
// Access: Authenticated Users
// ========================================

router.post(
  "/:id/ask",
  protect,
  aiRateLimiter,
  askMatchQuestion
);

export default router;