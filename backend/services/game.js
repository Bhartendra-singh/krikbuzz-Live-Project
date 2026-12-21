// ========================================
// KRIKBUZZ LIVE - CRICKET SCORING ENGINE
// ========================================

export const TOTAL_OVERS = 5;
export const BALLS_PER_OVER = 6;
export const MAX_WICKETS = 10;

// ========================================
// DEMO TEAMS
// ========================================

const teams = [
  [
    "A. Rana",
    "V. Sethi",
    "R. Kumar",
    "S. Gill",
    "K. Lal",
    "I. Dev",
    "Y. Roy",
    "P. Shah",
    "Z. Khan",
    "B. Rao",
    "H. Raj",
  ],
  [
    "J. Hart",
    "D. Wood",
    "C. Mills",
    "M. Finch",
    "T. Marsh",
    "L. Wade",
    "F. Bell",
    "A. Cook",
    "G. Reed",
    "E. Smith",
    "N. West",
  ],
];

// ========================================
// PREDICTION BUCKETS
// ========================================

export const buckets = ["0-5", "6-10", "11+"];

// ========================================
// PREDICTION POINTS CALCULATION
// ========================================

export function points(runs, pick) {
  const actualBucket =
    runs <= 5 ? 0 : runs <= 10 ? 1 : 2;

  const predictedBucket = buckets.indexOf(pick);

  if (predictedBucket === -1) {
    throw new Error("Invalid prediction bucket");
  }

  const difference = Math.abs(
    actualBucket - predictedBucket
  );

  if (difference === 0) return 10;
  if (difference === 1) return 3;

  return 0;
}

// ========================================
// INITIAL INNINGS STATE
// ========================================

export function initial(
  round = 1,
  innings = 1,
  target = null
) {
  return {
    round,
    innings,
    target,

    runs: 0,
    wickets: 0,
    legal: 0,
    overRuns: 0,
    extras: 0,

    strike: 0,
    other: 1,

    free: false,
    ended: false,

    bat: teams[innings - 1].map((name) => ({
      name,
      runs: 0,
      balls: 0,
      out: false,
    })),

    recent: [],

    overs: "0.0",
    rate: "0.00",
  };
}

// ========================================
// PREPARE NEXT INNINGS OR MATCH
// ========================================

function prepare(state) {
  if (!state.ended) {
    return state;
  }

  // First innings completed
  if (state.innings === 1) {
    return initial(
      state.round,
      2,
      state.runs + 1
    );
  }

  // Both innings completed
  // Start another match automatically

  return initial(state.round + 1);
}

// ========================================
// NEXT PREDICTION WINDOW
// ========================================

export function windowFor(state) {
  const s = prepare(state);

  const over =
    Math.floor(s.legal / BALLS_PER_OVER) +
    1 +
    (s.recent.length ? 1 : 0);

  if (over > TOTAL_OVERS) {
    if (s.innings === 1) {
      return {
        round: s.round,
        innings: 2,
        over: 1,
      };
    }

    return {
      round: s.round + 1,
      innings: 1,
      over: 1,
    };
  }

  return {
    round: s.round,
    innings: s.innings,
    over,
  };
}

// ========================================
// RANDOM DELIVERY GENERATOR
// ========================================

function generateDelivery() {
  const outcomes = [
    0, 0, 0,
    1, 1, 1, 1,
    2, 2,
    3,
    4, 4,
    6,
    "W",
    "Wd",
    "Nb",
  ];

  const index = Math.floor(
    Math.random() * outcomes.length
  );

  return outcomes[index];
}

// ========================================
// MAIN BALL SIMULATION FUNCTION
// ========================================

export function bowl(state, seq, code) {
  const s = structuredClone(prepare(state));

  const over =
    Math.floor(s.legal / BALLS_PER_OVER) + 1;

  const number =
    (s.legal % BALLS_PER_OVER) + 1;

  // Generate random delivery
  code ??= generateDelivery();

  // Free hit protection
  if (code === "W" && s.free) {
    code = 0;
  }

  const legal =
    code !== "Wd" && code !== "Nb";

  const wicket = code === "W";

  const runs = legal
    ? wicket
      ? 0
      : code
    : 1;

  // Current batsman and bowler
  const batter = s.bat[s.strike];

  const bowler =
    teams[2 - s.innings][11 - over];

  // Update team score
  s.runs += runs;
  s.overRuns += runs;

  s.recent.push(String(code));

  // ======================================
  // LEGAL DELIVERY
  // ======================================

  if (legal) {
    s.legal++;

    batter.balls++;
    batter.runs += runs;

    s.free = false;

    // Wicket handling
    if (wicket) {
      batter.out = true;

      s.wickets++;

      s.strike = s.wickets + 1;
    }

    // Strike rotation on odd runs
    if (runs % 2 !== 0) {
      [s.strike, s.other] = [
        s.other,
        s.strike,
      ];
    }
  }

  // ======================================
  // WIDE AND NO BALL
  // ======================================

  else {
    s.extras++;

    if (code === "Nb") {
      s.free = true;
    }
  }

  // ======================================
  // RUN RATE CALCULATION
  // ======================================

  s.rate = s.legal
    ? (
        (s.runs * BALLS_PER_OVER) /
        s.legal
      ).toFixed(2)
    : "0.00";

  // ======================================
  // OVERS CALCULATION
  // ======================================

  s.overs =
    Math.floor(s.legal / BALLS_PER_OVER) +
    "." +
    (s.legal % BALLS_PER_OVER);

  // ======================================
  // CHECK INNINGS COMPLETION
  // ======================================

  s.ended =
    s.legal === TOTAL_OVERS * BALLS_PER_OVER ||
    s.wickets === MAX_WICKETS ||
    (s.target !== null && s.runs >= s.target);

  // Check over completion
  const complete =
    legal && number === BALLS_PER_OVER;

  // ======================================
  // CREATE BALL EVENT
  // ======================================

  const ball = {
    type: "ball",
    matchId: "demo",

    seq,

    round: s.round,
    innings: s.innings,

    over,
    number,

    label: `${over - 1}.${number}`,

    code: String(code),

    runs,
    wicket,
    legal,

    batter: batter.name,
    bowler,

    overRuns: s.overRuns,

    complete,

    series: [...s.recent],

    at: Date.now(),
  };

  // ======================================
  // OVER COMPLETED
  // ======================================

  if (complete) {
    s.overRuns = 0;
    s.recent = [];

    // Change strike after over
    [s.strike, s.other] = [
      s.other,
      s.strike,
    ];
  }

  // ======================================
  // MATCH RESULT
  // ======================================

  if (s.ended && s.target !== null) {
    if (s.runs >= s.target) {
      s.result =
        `Australia win by ${
          MAX_WICKETS - s.wickets
        } wickets`;
    }

    else if (s.runs === s.target - 1) {
      s.result = "Match tied";
    }

    else {
      s.result =
        `India win by ${
          s.target - 1 - s.runs
        } runs`;
    }
  }

  // ======================================
  // FINAL DELIVERY RESPONSE
  // ======================================

  return {
    ...ball,
    score: s,
    next: windowFor(s),
  };
}