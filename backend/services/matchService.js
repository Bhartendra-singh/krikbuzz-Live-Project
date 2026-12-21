import prisma from "../config/db.js";

import {
  initial,
  bowl,
  windowFor,
  TOTAL_OVERS,
} from "./game.js";

// ========================================
// DEFAULT MATCH CONFIGURATION
// ========================================

export const MATCH_ID = "demo";

export const TEAM_A = "India";
export const TEAM_B = "Australia";

// ========================================
// INITIALIZE DEMO MATCH
// ========================================

export async function initializeMatch() {
  const match = await prisma.match.upsert({
    where: {
      id: MATCH_ID,
    },

    update: {},

    create: {
      id: MATCH_ID,
      teamA: TEAM_A,
      teamB: TEAM_B,
      totalOvers: TOTAL_OVERS,
      status: "LIVE",
      currentInnings: 1,
      currentRound: 1,
      lastSeq: 0,
    },
  });

  await ensureInnings(
    prisma,
    match.id,
    1,
    1
  );

  console.log("Demo match initialized");

  return match;
}

// ========================================
// CREATE OR FETCH INNINGS
// ========================================

export async function ensureInnings(
  db,
  matchId,
  round,
  number,
  target = null
) {
  const battingTeam =
    number === 1 ? TEAM_A : TEAM_B;

  const bowlingTeam =
    number === 1 ? TEAM_B : TEAM_A;

  return db.innings.upsert({
    where: {
      matchId_round_number: {
        matchId,
        round,
        number,
      },
    },

    update:
      target !== null
        ? { target }
        : {},

    create: {
      matchId,
      round,
      number,
      battingTeam,
      bowlingTeam,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target,
      isCompleted: false,
      highlights: [],
    },
  });
}

// ========================================
// GET MATCH BY ID
// ========================================

export async function getMatchById(
  matchId = MATCH_ID,
  db = prisma
) {
  return db.match.findUnique({
    where: {
      id: matchId,
    },
  });
}

// ========================================
// GET SPECIFIC INNINGS
// ========================================

export async function getInnings(
  matchId,
  round,
  number,
  db = prisma
) {
  return db.innings.findUnique({
    where: {
      matchId_round_number: {
        matchId,
        round,
        number,
      },
    },
  });
}

// ========================================
// GET CURRENT INNINGS BALLS
// ========================================

export async function getInningsBalls(
  matchId,
  round,
  inningsNo,
  db = prisma
) {
  return db.ball.findMany({
    where: {
      matchId,
      round,
      inningsNo,
    },

    orderBy: {
      seq: "asc",
    },
  });
}

// ========================================
// CONVERT DATABASE BALL TO DELIVERY CODE
// ========================================

export function getDeliveryCode(ball) {
  if (ball.extraType === "WIDE") {
    return "Wd";
  }

  if (ball.extraType === "NO_BALL") {
    return "Nb";
  }

  if (ball.isWicket) {
    return "W";
  }

  return ball.runs;
}

// ========================================
// RECOVER CURRENT MATCH STATE
// ========================================

export async function getMatchState(
  matchId = MATCH_ID,
  db = prisma
) {
  const match = await getMatchById(
    matchId,
    db
  );

  if (!match) {
    throw new Error("Match not found");
  }

  const innings = await getInnings(
    matchId,
    match.currentRound,
    match.currentInnings,
    db
  );

  if (!innings) {
    throw new Error("Innings not found");
  }

  const balls = await getInningsBalls(
    matchId,
    match.currentRound,
    match.currentInnings,
    db
  );

  // Initialize fresh innings state

  let state = initial(
    match.currentRound,
    match.currentInnings,
    innings.target
  );

  // Replay stored deliveries

  for (const ball of balls) {
    const code = getDeliveryCode(ball);

    const event = bowl(
      state,
      ball.seq,
      code
    );

    state = event.score;
  }

  return {
    match,
    innings,
    state,
    balls,
  };
}

// ========================================
// GET LIVE SCOREBOARD
// ========================================

export async function getLiveScore(
  matchId = MATCH_ID
) {
  const result = await prisma.$transaction(
    async (tx) => {
      return getMatchState(matchId, tx);
    },
    {
      isolationLevel: "RepeatableRead",
    }
  );

  const { match, innings, state } = result;

  return {
    id: match.id,

    teamA: match.teamA,
    teamB: match.teamB,

    status: match.status,

    totalOvers: match.totalOvers,

    round: match.currentRound,

    innings: match.currentInnings,

    battingTeam: innings.battingTeam,

    bowlingTeam: innings.bowlingTeam,

    runs: state.runs,

    wickets: state.wickets,

    overs: state.overs,

    legalBalls: state.legal,

    runRate: Number(state.rate),

    extras: state.extras,

    target: state.target,

    freeHit: state.free,

    currentOver: state.recent,

    batsmen: state.bat,

    striker:
      state.bat[state.strike]?.name ?? null,

    nonStriker:
      state.bat[state.other]?.name ?? null,

    seq: match.lastSeq,

    nextPrediction: windowFor(state),

    inningsCompleted: state.ended,

    result: state.result ?? null,

    highlights: innings.highlights,
  };
}

// ========================================
// GET ALL MATCHES
// ========================================

export async function getAllMatches() {
  const matches = await prisma.match.findMany({
    select: {
      id: true,
    },

    orderBy: {
      createdAt: "desc",
    },
  });

  return Promise.all(
    matches.map((match) =>
      getLiveScore(match.id)
    )
  );
}

// ========================================
// FORMAT DATABASE BALL FOR API
// ========================================

export function formatBall(ball) {
  return {
    type: "ball",

    matchId: ball.matchId,

    seq: ball.seq,

    round: ball.round,

    innings: ball.inningsNo,

    over: ball.overNumber,

    number: ball.ballNumber,

    label:
      `${ball.overNumber - 1}.${ball.ballNumber}`,

    code: String(getDeliveryCode(ball)),

    runs: ball.runs + ball.extraRuns,

    extraRuns: ball.extraRuns,

    extraType: ball.extraType,

    wicket: ball.isWicket,

    legal: ball.isLegal,

    batter: ball.batsman,

    bowler: ball.bowler,

    score: {
      runs: ball.totalRuns,

      wickets: ball.totalWickets,

      legal: ball.legalBalls,

      overs:
        `${Math.floor(ball.legalBalls / 6)}.` +
        `${ball.legalBalls % 6}`,

      rate: ball.legalBalls
        ? (
            (ball.totalRuns * 6) /
            ball.legalBalls
          ).toFixed(2)
        : "0.00",
    },

    commentary: ball.commentary,

    at: ball.createdAt.getTime(),
  };
}

// ========================================
// GET BALLS AFTER SEQUENCE NUMBER
// M3 - RECONNECT AND REPLAY
// ========================================

export async function getBallsSince(
  matchId,
  since = 0,
  limit
) {
  if (
    !Number.isSafeInteger(since) ||
    since < 0 ||
    since > 2147483647
  ) {
    throw new Error("Invalid sequence number");
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,

      seq: {
        gt: since,
      },
    },

    orderBy: {
      seq: "asc",
    },

    ...(limit !== undefined
      ? { take: limit }
      : {}),
  });

  return balls.map(formatBall);
}

// ========================================
// GET LATEST BALL
// ========================================

export async function getLatestBall(
  matchId = MATCH_ID,
  db = prisma
) {
  const ball = await db.ball.findFirst({
    where: {
      matchId,
    },

    orderBy: {
      seq: "desc",
    },
  });

  return ball ? formatBall(ball) : null;
}