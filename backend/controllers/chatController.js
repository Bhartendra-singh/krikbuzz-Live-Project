import {
  sendChatMessage,
  getChatHistory,
} from "../services/chatService.js";

// ========================================
// M5 - SEND CHAT MESSAGE
// POST /api/matches/:id/chat
// ========================================

export const postChatMessage = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const userId = req.user.id;

    const { text } = req.body ?? {};

    // Validate message

    if (
      typeof text !== "string" ||
      !text.trim()
    ) {
      return res.status(400).json({
        message: "Message text is required",
      });
    }

    // Send message through chat service

    const chatMessage = await sendChatMessage({
      userId,
      matchId: id,
      text,
    });

    // Return successful response

    return res.status(201).json({
      message: chatMessage,
    });

  } catch (error) {
    // Handle rate limit exceeded

    if (
      error.status === 429 &&
      error.retryAfter
    ) {
      res.set(
        "Retry-After",
        String(error.retryAfter)
      );
    }

    next(error);
  }
};

// ========================================
// GET CHAT HISTORY
// GET /api/matches/:id/chat
// ========================================

export const fetchChatHistory = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const { limit = "50" } = req.query;

    // Validate query parameter

    if (
      typeof limit !== "string" ||
      !/^\d+$/.test(limit)
    ) {
      return res.status(400).json({
        message: "Invalid limit parameter",
      });
    }

    const messageLimit = Number(limit);

    if (
      !Number.isInteger(messageLimit) ||
      messageLimit < 1 ||
      messageLimit > 100
    ) {
      return res.status(400).json({
        message: "Limit must be between 1 and 100",
      });
    }

    // Fetch chat messages

    const messages = await getChatHistory(
      id,
      messageLimit
    );

    return res.status(200).json({
      messages,
    });

  } catch (error) {
    next(error);
  }
};