import express from "express";

import {
  getMatches,
  getMatchDetails,
  getMatchBalls,
  simulateDelivery,
} from "../controllers/matchController.js";

import {
  protect,
  adminOnly,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ========================================
// M2 - GET ALL MATCHES
// GET /api/matches
// Access: Public
// ========================================

router.get("/", getMatches);

// ========================================
// M2 - GET MATCH DETAILS
// GET /api/matches/:id
// Access: Public
// ========================================

router.get("/:id", getMatchDetails);

// ========================================
// M3 - BALL BY BALL HISTORY AND REPLAY
// GET /api/matches/:id/balls?since=10
// Access: Public
// ========================================

router.get("/:id/balls", getMatchBalls);

// ========================================
// M1 & M2 - ADMIN MANUAL SIMULATION
// POST /api/matches/:id/simulate
// Access: Admin Only
// ========================================

router.post(
  "/:id/simulate",
  protect,
  adminOnly,
  simulateDelivery
);

export default router;