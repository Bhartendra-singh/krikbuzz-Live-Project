import express from "express";

import {
  fetchPublicKey,
  subscribeToNotifications,
  unsubscribeFromNotifications,
} from "../controllers/pushController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ========================================
// GET VAPID PUBLIC KEY
// GET /api/push/public-key
// Access: Public
// ========================================

router.get(
  "/public-key",
  fetchPublicKey
);

// ========================================
// SUBSCRIBE TO PUSH NOTIFICATIONS
// POST /api/push/subscribe
// Access: Authenticated Users
// ========================================

router.post(
  "/subscribe",
  protect,
  subscribeToNotifications
);

// ========================================
// UNSUBSCRIBE FROM PUSH NOTIFICATIONS
// POST /api/push/unsubscribe
// Access: Authenticated Users
// ========================================

router.post(
  "/unsubscribe",
  protect,
  unsubscribeFromNotifications
);

export default router;