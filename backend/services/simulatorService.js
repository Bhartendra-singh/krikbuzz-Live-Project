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

const MIN_GAP = 2200;

const MAX_RETRY_DELAY = 20000;

const WATCHDOG_TIMEOUT = 30000;

// ========================================
// SIMULATOR STATE
// ========================================

let simulatorTimer = null;

let isRunning = false;

let failures = 0;

let enabled = false;

let generation = 0;

let lastEmit = 0;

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

  // Remove predictions for unplayed overs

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
// PUBLIC SIMULATE BALL FUNCTION
// ========================================

// Preserve the existing function interface
// for controllers and other services.

export async function simulateBall(
  force = false
) {
  const { ball } = await attempt(force);

  return ball;
}

// ========================================
// SIMULATE ONE DELIVERY
// ========================================

async function attempt(force = false) {
  let retryDue = 0;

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
      // READ LAST DELIVERY TIMESTAMP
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
          retryDue =
            latestBall.createdAt.getTime() +
            MIN_GAP;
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
      // PREVENT DUPLICATE AUTOMATIC BALLS
      // ====================================

      // Check timing after match state recovery.
      // Avoid waiting inside the transaction.

      if (
        !force &&
        Date.now() < retryDue
      ) {
        return null;
      }

      // ====================================
      // GENERATE NEXT SEQUENCE NUMBER
      // ====================================

      const nextSeq = match.lastSeq + 1;

      // ====================================
      // GENERATE NEXT DELIVERY
      // ====================================

      const event = bowl(
        state,
        nextSeq
      );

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

      if (
        event.complete ||
        score.ended
      ) {
        await settlePredictions(
          tx,
          event
        );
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

  // ========================================
  // HANDLE EARLY DELIVERY ATTEMPT
  // ========================================

  if (!result) {
    return {
      ball: null,

      retryDue,
    };
  }

  // ========================================
  // CALCULATE ACTUAL DELIVERY INTERVAL
  // ========================================

  const now = Date.now();

  const gap = lastEmit
    ? now - lastEmit
    : null;

  lastEmit = now;

  // ========================================
  // EMIT LIVE BALL EVENT
  // ========================================

  simulatorEvents.emit(
    "ball",
    result
  );

  // ========================================
  // DELIVERY INTERVAL MONITORING
  // ========================================

  if (
    process.env.NODE_ENV === "development" &&
    gap !== null
  ) {
    console.log(
      `[Simulator] Emit gap: ${gap} ms | ` +
      `${gap <= 3000 ? "PASS" : "SLOW"}`
    );
  }

  // ========================================
  // EMIT OVER COMPLETION EVENT
  // ========================================

  if (
    result.complete ||
    result.score.ended
  ) {
    simulatorEvents.emit(
      "overCompleted",
      result
    );
  }

  // ========================================
  // EMIT WICKET EVENT
  // ========================================

  if (result.wicket) {
    simulatorEvents.emit(
      "wicket",
      result
    );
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

  return {
    ball: result,

    retryDue: 0,
  };
}

// ========================================
// CALCULATE DATABASE RETRY DELAY
// ========================================

function getRetryDelay() {
  return Math.min(
    MAX_RETRY_DELAY,

    SIMULATION_INTERVAL *
      2 ** Math.min(failures - 1, 3)
  );
}

// ========================================
// DYNAMIC SIMULATION SCHEDULER
// ========================================

function schedule(id, delay) {
  // Prevent scheduling after shutdown
  // or from an older simulator generation

  if (
    !enabled ||
    id !== generation
  ) {
    return;
  }

  simulatorTimer = setTimeout(
    () => {
      void tick(id);
    },

    Math.max(0, delay)
  );
}

// ========================================
// AUTOMATIC SIMULATION TICK
// ========================================

async function tick(id) {
  // Simulator stopped

  if (
    !enabled ||
    id !== generation
  ) {
    return;
  }

  simulatorTimer = null;

  // Prevent overlapping transactions

  if (isRunning) {
    schedule(id, 50);

    return;
  }

  isRunning = true;

  // Record operation start time

  const start = Date.now();

  // Schedule next attempt relative to start

  let due = start + SIMULATION_INTERVAL;

  // ======================================
  // SLOW TRANSACTION WATCHDOG
  // ======================================

  const watchdog = setTimeout(() => {
    console.warn(
      "[Simulator] Tick pending for 30 seconds. " +
      "Waiting for database result."
    );
  }, WATCHDOG_TIMEOUT);

  try {
    // Always read latest committed match state

    const {
      ball,
      retryDue,
    } = await attempt();

    // ====================================
    // DATABASE RECOVERY
    // ====================================

    if (failures > 0) {
      console.log(
        "[Simulator] Database transaction recovered"
      );

      console.log(
        `[Simulator] Previous failures: ${failures}`
      );
    }

    failures = 0;

    // ====================================
    // HANDLE DELIVERY INTERVAL GUARD
    // ====================================

    if (!ball) {
      // Retry when the minimum gap is satisfied.
      // Avoid skipping a complete simulation cycle.

      due = retryDue;

      if (
        process.env.NODE_ENV === "development"
      ) {
        console.log(
          `[Simulator] Guard retry in ` +
          `${Math.max(0, due - Date.now())} ms`
        );
      }
    }

  } catch (error) {
    // ====================================
    // AUTOMATIC DATABASE RETRY
    // ====================================

    failures++;

    const retryDelay = getRetryDelay();

    due = Date.now() + retryDelay;

    console.error(
      "----------------------------------------"
    );

    console.error(
      "[Simulator] Delivery execution failed"
    );

    console.error(
      "Error code:",
      error?.code || "UNKNOWN"
    );

    console.error(
      "Reason:",
      error?.message || "Unknown error"
    );

    console.error(
      "Consecutive failures:",
      failures
    );

    console.error(
      `Next attempt in ${retryDelay / 1000} seconds`
    );

    console.error(
      "----------------------------------------"
    );

  } finally {
    // ====================================
    // CLEANUP AND SCHEDULE NEXT DELIVERY
    // ====================================

    clearTimeout(watchdog);

    isRunning = false;

    // Subtract time already spent in database
    // operations from the next scheduled delay

    const remainingDelay =
      due - Date.now();

    schedule(
      id,
      remainingDelay
    );
  }
}

// ========================================
// START AUTOMATIC SIMULATOR
// ========================================

export async function startSimulator() {
  // Prevent duplicate simulator registration

  if (enabled) {
    console.log(
      "Simulator already running"
    );

    return;
  }

  enabled = true;

  const id = ++generation;

  try {
    // Recover or create demo match

    await initializeMatch();

    // Handle shutdown during initialization

    if (
      !enabled ||
      generation !== id
    ) {
      return;
    }

    failures = 0;

    lastEmit = 0;

    console.log(
      "-------------------------------------"
    );

    console.log(
      "Cricket Simulator Started"
    );

    console.log(
      `Match ID: ${MATCH_ID}`
    );

    console.log(
      "India vs Australia"
    );

    console.log(
      `Target Delivery Interval: ` +
      `${SIMULATION_INTERVAL} ms`
    );

    console.log(
      `Minimum Delivery Gap: ${MIN_GAP} ms`
    );

    console.log(
      "Dynamic scheduling enabled"
    );

    console.log(
      "Duplicate protection enabled"
    );

    console.log(
      "Automatic retry enabled"
    );

    console.log(
      "Slow transaction detection enabled"
    );

    console.log(
      "-------------------------------------"
    );

    // Generate initial delivery

    await tick(id);

  } catch (error) {
    if (generation === id) {
      enabled = false;
    }

    throw error;
  }
}

// ========================================
// STOP AUTOMATIC SIMULATOR
// ========================================

export function stopSimulator() {
  enabled = false;

  // Invalidate pending callbacks

  generation++;

  if (simulatorTimer !== null) {
    clearTimeout(simulatorTimer);

    simulatorTimer = null;
  }

  console.log(
    "Cricket Simulator Stopped"
  );
}

// ========================================
// ADMIN MANUAL SIMULATION
// ========================================

export async function manualSimulation() {
  return simulateBall(true);
}