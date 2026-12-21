import { EventEmitter } from "node:events";

import prisma from "../config/db.js";

import {
  bowl,
  buckets,
  points,
} from "./game.js";

import {
  MATCH_ID,
  initializeMatch,
  ensureInnings,
  getMatchState,
  formatBall,
} from "./matchService.js";

// ========================================
// SIMULATOR CONFIGURATION
// ========================================

const SIMULATION_INTERVAL = 2500;

let simulatorTimer = null;
let isRunning = false;

// ========================================
// EVENT EMITTER
// ========================================

export const simulatorEvents = new EventEmitter();

// ========================================
// DETERMINE EXTRA TYPE
// ========================================

function getExtraType(code) {
  if (code === "Wd") {
    return "WIDE";
  }

  if (code === "Nb") {
    return "NO_BALL";
  }

  return "NONE";
}

// ========================================
// SETTLE OVER PREDICTIONS
// ========================================

async function settlePredictions(tx, event) {
  for (const bucket of buckets) {
    const earnedPoints = points(
      event.overRuns,
      bucket
    );

    await tx.$executeRaw`
      UPDATE "Prediction"
      SET
        "actualRuns" = ${event.overRuns},
        "points" = ${earnedPoints},
        "isSettled" = true,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "matchId" = ${MATCH_ID}
        AND "round" = ${event.round}
        AND "inningsNo" = ${event.innings}
        AND "overNumber" = ${event.over}
        AND "bucket" = ${bucket}::"PredictionBucket"
        AND "isSettled" = false
    `;
  }

  // Cancel predictions for overs that
  // will not be played after an early finish.

  if (event.score.ended) {
    await tx.prediction.deleteMany({
      where: {
        matchId: MATCH_ID,
        round: event.round,
        inningsNo: event.innings,
        isSettled: false,
      },
    });
  }
}

// ========================================
// SIMULATE ONE DELIVERY
// ========================================

export async function simulateBall(
  force = false
) {
  const result = await prisma.$transaction(
    async (tx) => {

      // ====================================
      // LOCK MATCH ROW
      // ====================================

      const matches = await tx.$queryRaw`
        SELECT *
        FROM "Match"
        WHERE "id" = ${MATCH_ID}
        FOR UPDATE
      `;

      const match = matches[0];

      if (!match) {
        throw new Error("Demo match not found");
      }

      // ====================================
      // PREVENT DUPLICATE AUTOMATIC BALLS
      // ====================================

      if (!force && match.lastSeq > 0) {
        const latestBall = await tx.ball.findUnique({
          where: {
            matchId_seq: {
              matchId: MATCH_ID,
              seq: match.lastSeq,
            },
          },

          select: {
            createdAt: true,
          },
        });

        if (latestBall) {
          const elapsed =
            Date.now() -
            latestBall.createdAt.getTime();

          if (elapsed < 2200) {
            return null;
          }
        }
      }

      // ====================================
      // RECOVER CURRENT MATCH STATE
      // ====================================

      const { state } = await getMatchState(
        MATCH_ID,
        tx
      );

      // ====================================
      // GENERATE NEXT SEQUENCE NUMBER
      // ====================================

      const nextSeq = match.lastSeq + 1;

      // ====================================
      // GENERATE NEXT DELIVERY
      // ====================================

      const event = bowl(state, nextSeq);

      const score = event.score;

      // ====================================
      // CREATE INNINGS IF REQUIRED
      // ====================================

      if (
        event.round !== match.currentRound ||
        event.innings !== match.currentInnings
      ) {
        await ensureInnings(
          tx,
          MATCH_ID,
          event.round,
          event.innings,
          score.target
        );
      }

      // ====================================
      // CALCULATE RUNS AND EXTRAS
      // ====================================

      const extraType = getExtraType(
        event.code
      );

      const extraRuns = event.legal ? 0 : 1;

      const batsmanRuns = event.legal
        ? event.runs
        : 0;

      // ====================================
      // SAVE DELIVERY IN DATABASE
      // ====================================

      const savedBall = await tx.ball.create({
        data: {
          matchId: MATCH_ID,

          round: event.round,

          inningsNo: event.innings,

          seq: nextSeq,

          overNumber: event.over,

          ballNumber: event.number,

          batsman: event.batter,

          bowler: event.bowler,

          runs: batsmanRuns,

          extraRuns,

          extraType,

          isWicket: event.wicket,

          isLegal: event.legal,

          totalRuns: score.runs,

          totalWickets: score.wickets,

          legalBalls: score.legal,

          commentary: null,

          createdAt: new Date(event.at),
        },
      });

      // ====================================
      // UPDATE INNINGS SCOREBOARD
      // ====================================

      await tx.innings.update({
        where: {
          matchId_round_number: {
            matchId: MATCH_ID,
            round: event.round,
            number: event.innings,
          },
        },

        data: {
          runs: score.runs,

          wickets: score.wickets,

          legalBalls: score.legal,

          isCompleted: score.ended,
        },
      });

      // ====================================
      // UPDATE MATCH INFORMATION
      // ====================================

      await tx.match.update({
        where: {
          id: MATCH_ID,
        },

        data: {
          status: "LIVE",

          currentRound: event.round,

          currentInnings: event.innings,

          lastSeq: nextSeq,
        },
      });

      // ====================================
      // SETTLE PREDICTIONS
      // ====================================

      if (event.complete || score.ended) {
        await settlePredictions(tx, event);
      }

      // ====================================
      // RETURN SAVED DELIVERY
      // ====================================

      return {
        ...formatBall(savedBall),

        score,

        next: event.next,

        complete: event.complete,

        overRuns: event.overRuns,

        series: event.series,
      };
    },

    {
      maxWait: 5000,
      timeout: 15000,
    }
  );

  // No new delivery generated

  if (!result) {
    return null;
  }

  // ========================================
  // EMIT LIVE BALL EVENT
  // ========================================

  simulatorEvents.emit("ball", result);

  // ========================================
  // EMIT OVER COMPLETION EVENT
  // ========================================

  if (result.complete || result.score.ended) {
    simulatorEvents.emit(
      "overCompleted",
      result
    );
  }

  // ========================================
  // EMIT WICKET EVENT
  // ========================================

  if (result.wicket) {
    simulatorEvents.emit("wicket", result);
  }

  // ========================================
  // EMIT INNINGS COMPLETION EVENT
  // ========================================

  if (result.score.ended) {
    simulatorEvents.emit(
      "inningsCompleted",
      result
    );
  }

  // ========================================
  // EMIT MATCH COMPLETION EVENT
  // ========================================

  if (
    result.score.ended &&
    result.innings === 2
  ) {
    simulatorEvents.emit(
      "matchCompleted",
      result
    );
  }

  // ========================================
  // DEVELOPMENT LOGGING
  // ========================================

  if (process.env.NODE_ENV === "development") {
    console.log(
      `[BALL ${result.seq}] ` +
      `Round ${result.round} | ` +
      `Innings ${result.innings} | ` +
      `Over ${result.label} | ` +
      `Delivery ${result.code} | ` +
      `Score ${result.score.runs}/` +
      `${result.score.wickets}`
    );
  }

  return result;
}

// ========================================
// AUTOMATIC SIMULATION TICK
// ========================================

async function simulationTick() {
  if (isRunning) {
    return;
  }

  isRunning = true;

  try {
    await simulateBall();
  } catch (error) {
    console.error(
      "Simulator Error:",
      error.message
    );
  } finally {
    isRunning = false;
  }
}

// ========================================
// START AUTOMATIC SIMULATOR
// ========================================

export async function startSimulator() {
  if (simulatorTimer) {
    console.log("Simulator already running");
    return;
  }

  await initializeMatch();

  console.log("-------------------------------------");
  console.log("Cricket Simulator Started");
  console.log(`Match ID: ${MATCH_ID}`);
  console.log("India vs Australia");
  console.log("Delivery Interval: 2.5 seconds");
  console.log("-------------------------------------");

  simulatorTimer = setInterval(
    simulationTick,
    SIMULATION_INTERVAL
  );

  await simulationTick();
}

// ========================================
// STOP AUTOMATIC SIMULATOR
// ========================================

export function stopSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);

    simulatorTimer = null;

    console.log("Cricket Simulator Stopped");
  }
}

// ========================================
// ADMIN MANUAL SIMULATION
// ========================================

export async function manualSimulation() {
  return simulateBall(true);
}