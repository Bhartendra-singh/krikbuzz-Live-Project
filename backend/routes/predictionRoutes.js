import express from "express";

import {
  submitPrediction,
  fetchLeaderboard,
  fetchUserPredictions,
  fetchPredictionWindow,
} from "../controllers/predictionController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ========================================
// M4 - SUBMIT PREDICTION
// POST /api/matches/:id/predictions
// Access: Authenticated Users
// ========================================

router.post(
  "/:id/predictions",
  protect,
  submitPrediction
);

// ========================================
// M4 - GET LIVE LEADERBOARD
// GET /api/matches/:id/leaderboard
// Access: Public
// ========================================

router.get(
  "/:id/leaderboard",
  fetchLeaderboard
);

// ========================================
// GET USER PREDICTION HISTORY
// GET /api/matches/:id/predictions/me
// Access: Authenticated Users
// ========================================

router.get(
  "/:id/predictions/me",
  protect,
  fetchUserPredictions
);

// ========================================
// GET NEXT PREDICTION WINDOW
// GET /api/matches/:id/prediction-window
// Access: Public
// ========================================

router.get(
  "/:id/prediction-window",
  fetchPredictionWindow
);

export default router;