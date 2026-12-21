import prisma from "../config/db.js";

import {
  MATCH_ID,
  getMatchById,
} from "./matchService.js";

import {
  moderateMessage,
} from "./aiService.js";

import {
  broadcastEvent,
} from "./socketService.js";

// ========================================
// CHAT CONFIGURATION
// ========================================

const MAX_MESSAGE_LENGTH = 500;

const RATE_LIMIT_WINDOW = 10000;

const MAX_MESSAGES = 5;

const DEFAULT_CHAT_LIMIT = 50;

const MAX_CHAT_LIMIT = 100;

// ========================================
// RATE LIMIT STORAGE
// ========================================

const messageAttempts = new Map();

// ========================================
// CUSTOM ERROR HANDLER
// ========================================

function createError(message, status) {
  const error = new Error(message);

  error.status = status;

  return error;
}

// ========================================
// VALIDATE CHAT MESSAGE
// ========================================

function validateMessage(text) {
  if (typeof text !== "string") {
    throw createError(
      "Message must be a string",
      400
    );
  }

  const cleanedText = text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();

  if (!cleanedText) {
    throw createError(
      "Message cannot be empty",
      400
    );
  }

  if (cleanedText.length > MAX_MESSAGE_LENGTH) {
    throw createError(
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
      400
    );
  }

  return cleanedText;
}

// ========================================
// SLIDING WINDOW RATE LIMITER
// ========================================

function checkRateLimit(userId) {
  const now = Date.now();

  const windowStart = now - RATE_LIMIT_WINDOW;

  // Get previous message timestamps

  const attempts = messageAttempts.get(userId) ?? [];

  // Remove expired timestamps

  const recentAttempts = attempts.filter(
    (timestamp) => timestamp > windowStart
  );

  // Check request limit

  if (recentAttempts.length >= MAX_MESSAGES) {
    const retryAfter = Math.ceil(
      (
        recentAttempts[0] +
        RATE_LIMIT_WINDOW -
        now
      ) / 1000
    );

    const error = createError(
      "Maximum 5 messages allowed per 10 seconds",
      429
    );

    error.retryAfter = retryAfter;

    throw error;
  }

  // Register current attempt

  recentAttempts.push(now);

  messageAttempts.set(
    userId,
    recentAttempts
  );
}

// ========================================
// CLEANUP EXPIRED RATE LIMIT ENTRIES
// ========================================

const cleanupTimer = setInterval(() => {
  const now = Date.now();

  for (const [userId, attempts] of messageAttempts) {
    const recentAttempts = attempts.filter(
      (timestamp) =>
        timestamp > now - RATE_LIMIT_WINDOW
    );

    if (recentAttempts.length === 0) {
      messageAttempts.delete(userId);
    } else {
      messageAttempts.set(
        userId,
        recentAttempts
      );
    }
  }
}, 30000);

cleanupTimer.unref();

// ========================================
// FORMAT CHAT MESSAGE
// ========================================

function formatChatMessage(message) {
  return {
    id: message.id,

    matchId: message.matchId,

    userId: message.userId,

    name: message.user.name,

    role: message.user.role,

    text: message.text,

    createdAt: message.createdAt,
  };
}

// ========================================
// M5 - SEND CHAT MESSAGE
// ========================================

export async function sendChatMessage({
  userId,
  matchId,
  text,
}) {
  // Validate authenticated user

  if (!userId) {
    throw createError(
      "Authentication required",
      401
    );
  }

  // Validate match ID

  if (matchId !== MATCH_ID) {
    throw createError(
      "Match not found",
      404
    );
  }

  // Validate message content

  const cleanedText = validateMessage(text);

  // Apply sliding window rate limit

  checkRateLimit(userId);

  // Check whether match exists

  const match = await getMatchById(matchId);

  if (!match) {
    throw createError(
      "Match not found",
      404
    );
  }

  // ======================================
  // AI CHAT MODERATION
  // ======================================

  const moderation = await moderateMessage(
    cleanedText
  );

  // AI provider unavailable

  if (moderation.unavailable) {
    throw createError(
      "Chat moderation temporarily unavailable",
      503
    );
  }

  // Block abusive messages

  if (!moderation.allowed) {
    throw createError(
      moderation.reason ||
        "Message violates community guidelines",
      422
    );
  }

  // ======================================
  // SAVE MESSAGE IN POSTGRESQL
  // ======================================

  const savedMessage =
    await prisma.chatMessage.create({
      data: {
        userId,

        matchId,

        text: cleanedText,
      },

      include: {
        user: {
          select: {
            name: true,
            role: true,
          },
        },
      },
    });

  // ======================================
  // FORMAT RESPONSE
  // ======================================

  const message = formatChatMessage(
    savedMessage
  );

  // ======================================
  // REAL-TIME WEBSOCKET BROADCAST
  // ======================================

  broadcastEvent({
    type: "chat",

    matchId,

    message,
  });

  return message;
}

// ========================================
// GET CHAT HISTORY
// ========================================

export async function getChatHistory(
  matchId = MATCH_ID,
  limit = DEFAULT_CHAT_LIMIT
) {
  // Validate match ID

  if (matchId !== MATCH_ID) {
    throw createError(
      "Match not found",
      404
    );
  }

  // Validate limit

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_CHAT_LIMIT
  ) {
    throw createError(
      "Limit must be between 1 and 100",
      400
    );
  }

  const match = await getMatchById(matchId);

  if (!match) {
    throw createError(
      "Match not found",
      404
    );
  }

  // Retrieve latest messages

  const messages =
    await prisma.chatMessage.findMany({
      where: {
        matchId,
      },

      include: {
        user: {
          select: {
            name: true,
            role: true,
          },
        },
      },

      orderBy: [
        {
          createdAt: "desc",
        },
        {
          id: "desc",
        },
      ],

      take: limit,
    });

  // Return messages in chronological order

  return messages
    .reverse()
    .map(formatChatMessage);
}