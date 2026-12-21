import prisma from "../config/db.js";

import {
  PredictionBucket,
} from "../generated/prisma/enums.ts";

import {
  buckets,
  windowFor,
} from "./game.js";

import {
  MATCH_ID,
  getMatchState,
  ensureInnings,
} from "./matchService.js";

import {
  simulatorEvents,
} from "./simulatorService.js";

import {
  broadcastEvent,
} from "./socketService.js";

// ========================================
// PREDICTION BUCKET MAPPING
// ========================================

const bucketMap = {
  "0-5": PredictionBucket.ZERO_TO_FIVE,
  "6-10": PredictionBucket.SIX_TO_TEN,
  "11+": PredictionBucket.ELEVEN_PLUS,
};

// ========================================
// CONVERT DATABASE BUCKET TO API BUCKET
// ========================================

function formatBucket(value) {
  return Object.keys(bucketMap).find(
    (key) => bucketMap[key] === value
  );
}

// ========================================
// CUSTOM SERVICE ERROR
// ========================================

function createError(message, status) {
  const error = new Error(message);

  error.status = status;

  return error;
}

// ========================================
// VALIDATE PREDICTION INPUT
// ========================================

function validatePrediction(
  innings,
  over,
  bucket
) {
  if (![1, 2].includes(innings)) {
    throw createError(
      "Innings must be 1 or 2",
      400
    );
  }

  if (!Number.isInteger(over) || over < 1) {
    throw createError(
      "Invalid over number",
      400
    );
  }

  if (!buckets.includes(bucket)) {
    throw createError(
      "Bucket must be 0-5, 6-10 or 11+",
      400
    );
  }
}

// ========================================
// GET CURRENT PREDICTION WINDOW
// ========================================

export async function getPredictionWindow(
  matchId = MATCH_ID
) {
  if (matchId !== MATCH_ID) {
    throw createError("Match not found", 404);
  }

  return prisma.$transaction(
    async (tx) => {
      const { state } = await getMatchState(
        matchId,
        tx
      );

      const nextWindow = windowFor(state);

      return {
        matchId,

        round: nextWindow.round,

        innings: nextWindow.innings,

        over: nextWindow.over,

        availableBuckets: buckets,
      };
    },
    {
      isolationLevel: "RepeatableRead",
    }
  );
}

// ========================================
// SUBMIT PREDICTION
// ========================================

export async function createPrediction({
  userId,
  matchId,
  innings,
  over,
  bucket,
  round,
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

  // Validate prediction input

  validatePrediction(
    innings,
    over,
    bucket
  );

  try {
    const prediction = await prisma.$transaction(
      async (tx) => {

        // ====================================
        // LOCK MATCH ROW
        // ====================================

        const matches = await tx.$queryRaw`
          SELECT *
          FROM "Match"
          WHERE "id" = ${matchId}
          FOR UPDATE
        `;

        const match = matches[0];

        if (!match) {
          throw createError(
            "Match not found",
            404
          );
        }

        // ====================================
        // CHECK MATCH STATUS
        // ====================================

        if (match.status !== "LIVE") {
          throw createError(
            "Match is not live",
            409
          );
        }

        // ====================================
        // VALIDATE OVER LIMIT
        // ====================================

        if (over > match.totalOvers) {
          throw createError(
            "Over exceeds match limit",
            400
          );
        }

        // ====================================
        // GET LATEST MATCH STATE
        // ====================================

        const { state } = await getMatchState(
          matchId,
          tx
        );

        const nextWindow = windowFor(state);

        // ====================================
        // CHECK PREDICTION WINDOW
        // ====================================

        if (
          innings !== nextWindow.innings ||
          over !== nextWindow.over ||
          (
            round !== undefined &&
            round !== nextWindow.round
          )
        ) {
          throw createError(
            "Prediction window is closed or unavailable",
            409
          );
        }

        // ====================================
        // ENSURE INNINGS EXISTS
        // ====================================

        await ensureInnings(
          tx,
          matchId,
          nextWindow.round,
          nextWindow.innings
        );

        // ====================================
        // CHECK IF OVER ALREADY STARTED
        // ====================================

        const existingBall =
          await tx.ball.findFirst({
            where: {
              matchId,

              round: nextWindow.round,

              inningsNo: innings,

              overNumber: over,
            },

            select: {
              id: true,
            },
          });

        if (existingBall) {
          throw createError(
            "Prediction locked. Over already started",
            409
          );
        }

        // ====================================
        // PREVENT DUPLICATE PREDICTIONS
        // ====================================

        const existingPrediction =
          await tx.prediction.findUnique({
            where: {
              userId_matchId_round_inningsNo_overNumber: {
                userId,

                matchId,

                round: nextWindow.round,

                inningsNo: innings,

                overNumber: over,
              },
            },
          });

        if (existingPrediction) {
          throw createError(
            "You have already predicted this over",
            409
          );
        }

        // ====================================
        // SAVE PREDICTION
        // ====================================

        const savedPrediction =
          await tx.prediction.create({
            data: {
              userId,

              matchId,

              round: nextWindow.round,

              inningsNo: innings,

              overNumber: over,

              bucket: bucketMap[bucket],

              actualRuns: null,

              points: null,

              isSettled: false,
            },
          });

        return savedPrediction;
      },

      {
        maxWait: 5000,
        timeout: 15000,
      }
    );

    return {
      id: prediction.id,

      matchId: prediction.matchId,

      round: prediction.round,

      innings: prediction.inningsNo,

      over: prediction.overNumber,

      bucket: formatBucket(prediction.bucket),

      points: prediction.points,

      isSettled: prediction.isSettled,

      createdAt: prediction.createdAt,
    };

  } catch (error) {
    // Database-level duplicate protection

    if (error.code === "P2002") {
      throw createError(
        "You have already predicted this over",
        409
      );
    }

    throw error;
  }
}

// ========================================
// GET LEADERBOARD
// ========================================

export async function getLeaderboard(
  matchId = MATCH_ID
) {
  if (matchId !== MATCH_ID) {
    throw createError(
      "Match not found",
      404
    );
  }

  const leaderboard = await prisma.$queryRaw`
    SELECT
      u."id" AS "userId",

      u."name" AS "name",

      COALESCE(
        SUM(p."points"),
        0
      )::INTEGER AS "points",

      COUNT(*)::INTEGER
        AS "totalPredictions",

      COUNT(*) FILTER (
        WHERE p."points" = 10
      )::INTEGER AS "correctPredictions",

      COUNT(*) FILTER (
        WHERE p."points" = 3
      )::INTEGER AS "adjacentPredictions"

    FROM "Prediction" p

    JOIN "User" u
      ON p."userId" = u."id"

    WHERE p."matchId" = ${matchId}
      AND p."isSettled" = true

    GROUP BY
      u."id",
      u."name"

    ORDER BY
      "points" DESC,
      "correctPredictions" DESC,
      u."id" ASC

    LIMIT 100
  `;

  return leaderboard.map((player, index) => ({
    rank: index + 1,

    userId: player.userId,

    name: player.name,

    points: player.points,

    totalPredictions:
      player.totalPredictions,

    correctPredictions:
      player.correctPredictions,

    adjacentPredictions:
      player.adjacentPredictions,
  }));
}

// ========================================
// GET USER PREDICTION HISTORY
// ========================================

export async function getUserPredictions(
  userId,
  matchId = MATCH_ID
) {
  if (!userId) {
    throw createError(
      "Authentication required",
      401
    );
  }

  if (matchId !== MATCH_ID) {
    throw createError(
      "Match not found",
      404
    );
  }

  const predictions =
    await prisma.prediction.findMany({
      where: {
        userId,
        matchId,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 50,
    });

  return predictions.map((prediction) => ({
    id: prediction.id,

    matchId: prediction.matchId,

    round: prediction.round,

    innings: prediction.inningsNo,

    over: prediction.overNumber,

    bucket: formatBucket(prediction.bucket),

    actualRuns: prediction.actualRuns,

    points: prediction.points,

    isSettled: prediction.isSettled,

    createdAt: prediction.createdAt,
  }));
}

// ========================================
// BROADCAST LIVE LEADERBOARD
// ========================================

export async function broadcastLeaderboard(
  matchId = MATCH_ID
) {
  try {
    const leaderboard =
      await getLeaderboard(matchId);

    broadcastEvent({
      type: "leaderboard",

      matchId,

      leaderboard,

      updatedAt: Date.now(),
    });

  } catch (error) {
    console.error(
      "Leaderboard broadcast error:",
      error.message
    );
  }
}

// ========================================
// INITIALIZE PREDICTION EVENTS
// ========================================

let predictionEventsInitialized = false;

export function initializePredictionEvents() {
  if (predictionEventsInitialized) {
    return;
  }

  predictionEventsInitialized = true;

  simulatorEvents.on(
    "overCompleted",
    (event) => {
      void broadcastLeaderboard(
        event.matchId
      );
    }
  );

  console.log(
    "Prediction events initialized"
  );
}