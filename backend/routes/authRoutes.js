import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  signup,
  login,
} from "../controllers/authController.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many attempts. Please try again later.",
  },
});

router.post("/signup", authLimiter, signup);

router.post("/login", authLimiter, login);

export default router;