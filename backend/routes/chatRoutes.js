import express from "express";

import {
  postChatMessage,
  fetchChatHistory,
} from "../controllers/chatController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ========================================
// M5 - SEND CHAT MESSAGE
// POST /api/matches/:id/chat
// Access: Authenticated Users
// ========================================

router.post(
  "/:id/chat",
  protect,
  postChatMessage
);

// ========================================
// M5 - GET CHAT HISTORY
// GET /api/matches/:id/chat
// Access: Public
// ========================================

router.get(
  "/:id/chat",
  fetchChatHistory
);

export default router;