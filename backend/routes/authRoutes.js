import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  signup,
  login,
} from "../controllers/authController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Authentication rate limiter
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many attempts. Please try again later.",
  },
});

// Register user
router.post("/signup", authLimiter, signup);

// Login user
router.post("/login", authLimiter, login);

// Get authenticated user
router.get("/me", protect, (req, res) => {
  res.status(200).json({
    user: req.user,
  });
});

export default router;