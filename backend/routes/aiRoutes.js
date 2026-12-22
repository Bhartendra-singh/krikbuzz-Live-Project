import express from "express";

import {
  askMatchQuestion,
} from "../controllers/aiController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

import {
  checkAIRateLimit,
} from "../services/rateLimitService.js";

const router = express.Router();

// ========================================
// DISTRIBUTED AI RATE LIMIT MIDDLEWARE
// ========================================

const aiRateLimiter = async (
  req,
  res,
  next
) => {
  try {
    const userId = req.user.id;

    // Check distributed rate limit

    const result = await checkAIRateLimit(
      userId
    );

    // Set remaining request limit header

    res.set(
      "X-RateLimit-Remaining",
      String(result.remaining)
    );

    next();

  } catch (error) {
    // Handle rate limit exceeded

    if (error.status === 429) {
      res.set(
        "Retry-After",
        String(error.retryAfter || 1)
      );

      res.set(
        "X-RateLimit-Remaining",
        "0"
      );
    }

    next(error);
  }
};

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