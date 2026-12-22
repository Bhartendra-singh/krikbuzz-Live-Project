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

import {
  checkChatRateLimit,
} from "./rateLimitService.js";

// ========================================
// CHAT CONFIGURATION
// ========================================

const MAX_MESSAGE_LENGTH = 500;

const DEFAULT_CHAT_LIMIT = 50;

const MAX_CHAT_LIMIT = 100;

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

  // Normalize message and remove
  // invisible characters

  const cleanedText = text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();

  // Prevent empty messages

  if (!cleanedText) {
    throw createError(
      "Message cannot be empty",
      400
    );
  }

  // Validate message length

  if (cleanedText.length > MAX_MESSAGE_LENGTH) {
    throw createError(
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`,
      400
    );
  }

  return cleanedText;
}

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
  // ======================================
  // VALIDATE AUTHENTICATED USER
  // ======================================

  if (!userId) {
    throw createError(
      "Authentication required",
      401
    );
  }

  // ======================================
  // VALIDATE MATCH ID
  // ======================================

  if (matchId !== MATCH_ID) {
    throw createError(
      "Match not found",
      404
    );
  }

  // ======================================
  // VALIDATE MESSAGE CONTENT
  // ======================================

  const cleanedText = validateMessage(text);

  // ======================================
  // DISTRIBUTED RATE LIMITING
  // MAXIMUM 5 MESSAGES PER 10 SECONDS
  // ======================================

  await checkChatRateLimit(userId);

  // ======================================
  // VERIFY MATCH EXISTS
  // ======================================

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

  // AI service unavailable

  if (moderation.unavailable) {
    throw createError(
      "Chat moderation temporarily unavailable",
      503
    );
  }

  // Reject abusive messages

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
  // FORMAT MESSAGE
  // ======================================

  const message = formatChatMessage(
    savedMessage
  );

  // ======================================
  // WEBSOCKET + REDIS BROADCAST
  // ======================================

  broadcastEvent({
    type: "chat",

    matchId,

    message,
  });

  // ======================================
  // DEVELOPMENT LOGGING
  // ======================================

  if (process.env.NODE_ENV === "development") {
    console.log(
      `[Chat] Message saved | ` +
      `Match: ${matchId} | ` +
      `Message ID: ${message.id}`
    );
  }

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

  // Validate message limit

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

  // Check match existence

  const match = await getMatchById(matchId);

  if (!match) {
    throw createError(
      "Match not found",
      404
    );
  }

  // ======================================
  // FETCH MESSAGES FROM DATABASE
  // ======================================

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