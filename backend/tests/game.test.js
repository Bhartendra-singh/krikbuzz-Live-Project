import test from "node:test";

import assert from "node:assert/strict";

import {
  initial,
  bowl,
  points,
  windowFor,
  TOTAL_OVERS,
  BALLS_PER_OVER,
  MAX_WICKETS,
} from "../services/game.js";

// ========================================
// TEST 1 - INITIAL MATCH STATE
// ========================================

test("Initial match state should be correct", () => {
  const state = initial();

  assert.equal(state.round, 1);
  assert.equal(state.innings, 1);
  assert.equal(state.runs, 0);
  assert.equal(state.wickets, 0);
  assert.equal(state.legal, 0);
  assert.equal(state.overs, "0.0");
  assert.equal(state.rate, "0.00");
  assert.equal(state.ended, false);
  assert.equal(state.target, null);
  assert.equal(state.bat.length, 11);
});

// ========================================
// TEST 2 - DOT BALL
// ========================================

test("Dot ball should not increase runs", () => {
  const state = initial();

  const event = bowl(state, 1, 0);

  assert.equal(event.score.runs, 0);
  assert.equal(event.score.legal, 1);
  assert.equal(event.score.overs, "0.1");
  assert.equal(event.legal, true);
});

// ========================================
// TEST 3 - SINGLE RUN
// ========================================

test("Single should increase runs and rotate strike", () => {
  const event = bowl(initial(), 1, 1);

  assert.equal(event.score.runs, 1);
  assert.equal(event.score.strike, 1);
  assert.equal(event.score.other, 0);
  assert.equal(event.score.bat[0].runs, 1);
});

// ========================================
// TEST 4 - DOUBLE RUN
// ========================================

test("Two runs should preserve strike", () => {
  const event = bowl(initial(), 1, 2);

  assert.equal(event.score.runs, 2);
  assert.equal(event.score.strike, 0);
  assert.equal(event.score.other, 1);
});

// ========================================
// TEST 5 - FOUR RUNS
// ========================================

test("Boundary should add four runs", () => {
  const event = bowl(initial(), 1, 4);

  assert.equal(event.score.runs, 4);
  assert.equal(event.score.bat[0].runs, 4);
  assert.equal(event.score.legal, 1);
});

// ========================================
// TEST 6 - SIX RUNS
// ========================================

test("Six should add six runs", () => {
  const event = bowl(initial(), 1, 6);

  assert.equal(event.score.runs, 6);
  assert.equal(event.score.bat[0].runs, 6);
  assert.equal(event.score.legal, 1);
});

// ========================================
// TEST 7 - WICKET
// ========================================

test("Wicket should dismiss the current batter", () => {
  const event = bowl(initial(), 1, "W");

  assert.equal(event.wicket, true);
  assert.equal(event.score.wickets, 1);
  assert.equal(event.score.bat[0].out, true);
  assert.equal(event.score.strike, 2);
  assert.equal(event.score.runs, 0);
});

// ========================================
// TEST 8 - WIDE BALL
// ========================================

test("Wide should add an extra without a legal ball", () => {
  const event = bowl(initial(), 1, "Wd");

  assert.equal(event.score.runs, 1);
  assert.equal(event.score.extras, 1);
  assert.equal(event.score.legal, 0);
  assert.equal(event.score.overs, "0.0");
  assert.equal(event.legal, false);
});

// ========================================
// TEST 9 - NO BALL
// ========================================

test("No-ball should award an extra and free hit", () => {
  const event = bowl(initial(), 1, "Nb");

  assert.equal(event.score.runs, 1);
  assert.equal(event.score.extras, 1);
  assert.equal(event.score.legal, 0);
  assert.equal(event.score.free, true);
  assert.equal(event.legal, false);
});

// ========================================
// TEST 10 - FREE HIT PROTECTION
// ========================================

test("Ordinary wicket should be prevented on free hit", () => {
  const noBall = bowl(initial(), 1, "Nb");

  const freeHit = bowl(noBall.score, 2, "W");

  assert.equal(freeHit.wicket, false);
  assert.equal(freeHit.score.wickets, 0);
  assert.equal(freeHit.score.free, false);
  assert.equal(freeHit.score.legal, 1);
});

// ========================================
// TEST 11 - FREE HIT AFTER WIDE
// ========================================

test("Free hit should remain active after a wide", () => {
  const noBall = bowl(initial(), 1, "Nb");

  const wide = bowl(noBall.score, 2, "Wd");

  assert.equal(wide.score.free, true);
  assert.equal(wide.score.legal, 0);
  assert.equal(wide.score.runs, 2);
});

// ========================================
// TEST 12 - OVER COMPLETION
// ========================================

test("Six legal deliveries should complete an over", () => {
  let state = initial();

  let event;

  for (let i = 1; i <= BALLS_PER_OVER; i++) {
    event = bowl(state, i, 1);

    state = event.score;
  }

  assert.equal(state.legal, 6);
  assert.equal(state.overs, "1.0");
  assert.equal(state.runs, 6);
  assert.equal(state.overRuns, 0);
  assert.equal(event.complete, true);
  assert.equal(event.overRuns, 6);
});

// ========================================
// TEST 13 - RUN RATE CALCULATION
// ========================================

test("Run rate should be calculated correctly", () => {
  let state = initial();

  const deliveries = [4, 6, 1, 2, 0, 1];

  deliveries.forEach((runs, index) => {
    state = bowl(
      state,
      index + 1,
      runs
    ).score;
  });

  assert.equal(state.runs, 14);
  assert.equal(state.legal, 6);
  assert.equal(state.rate, "14.00");
});

// ========================================
// TEST 14 - STRIKE CHANGE AFTER OVER
// ========================================

test("Strike should rotate after over completion", () => {
  let state = initial();

  for (let i = 1; i <= BALLS_PER_OVER; i++) {
    state = bowl(state, i, 0).score;
  }

  assert.equal(state.strike, 1);
  assert.equal(state.other, 0);
});

// ========================================
// TEST 15 - ALL OUT
// ========================================

test("Ten wickets should end the innings", () => {
  let state = initial();

  for (let i = 1; i <= MAX_WICKETS; i++) {
    state = bowl(state, i, "W").score;
  }

  assert.equal(state.wickets, 10);
  assert.equal(state.ended, true);
});

// ========================================
// TEST 16 - FIRST INNINGS COMPLETION
// ========================================

test("Maximum overs should complete first innings", () => {
  let state = initial();

  const totalBalls =
    TOTAL_OVERS * BALLS_PER_OVER;

  for (let i = 1; i <= totalBalls; i++) {
    state = bowl(state, i, 1).score;
  }

  assert.equal(state.legal, 30);
  assert.equal(state.overs, "5.0");
  assert.equal(state.ended, true);

  const nextBall = bowl(
    state,
    totalBalls + 1,
    0
  );

  assert.equal(nextBall.innings, 2);
  assert.equal(nextBall.score.target, 31);
  assert.equal(nextBall.round, 1);
});

// ========================================
// TEST 17 - SUCCESSFUL TARGET CHASE
// ========================================

test("Reaching target should complete the match", () => {
  const state = initial(1, 2, 6);

  const result = bowl(state, 1, 6);

  assert.equal(result.score.runs, 6);
  assert.equal(result.score.ended, true);

  assert.match(
    result.score.result,
    /Australia win/
  );
});

// ========================================
// TEST 18 - AUTOMATIC MATCH LOOPING
// ========================================

test("Completed match should start another round", () => {
  const state = initial(1, 2, 1);

  const completedMatch = bowl(
    state,
    100,
    1
  );

  const nextMatch = bowl(
    completedMatch.score,
    101,
    4
  );

  assert.equal(nextMatch.round, 2);
  assert.equal(nextMatch.innings, 1);
  assert.equal(nextMatch.seq, 101);
  assert.equal(nextMatch.score.runs, 4);
  assert.equal(nextMatch.score.target, null);
  assert.equal(nextMatch.score.wickets, 0);
});

// ========================================
// TEST 19 - PREDICTION SCORING
// ========================================

test("Prediction buckets should award correct points", () => {
  // Correct predictions

  assert.equal(points(0, "0-5"), 10);
  assert.equal(points(5, "0-5"), 10);
  assert.equal(points(6, "6-10"), 10);
  assert.equal(points(10, "6-10"), 10);
  assert.equal(points(11, "11+"), 10);
  assert.equal(points(25, "11+"), 10);

  // Adjacent predictions

  assert.equal(points(6, "0-5"), 3);
  assert.equal(points(5, "6-10"), 3);
  assert.equal(points(11, "6-10"), 3);
  assert.equal(points(10, "11+"), 3);

  // Incorrect predictions

  assert.equal(points(15, "0-5"), 0);
  assert.equal(points(2, "11+"), 0);

  // Invalid prediction bucket

  assert.throws(() => {
    points(10, "INVALID");
  }, /Invalid prediction bucket/);
});

// ========================================
// TEST 20 - PREDICTION WINDOW LOCKING
// ========================================

test("Prediction window should advance after first delivery", () => {
  const state = initial();

  const firstWindow = windowFor(state);

  assert.equal(firstWindow.over, 1);
  assert.equal(firstWindow.innings, 1);

  // Even a wide should lock the current over

  const firstBall = bowl(state, 1, "Wd");

  const nextWindow = windowFor(
    firstBall.score
  );

  assert.equal(nextWindow.over, 2);
  assert.equal(nextWindow.innings, 1);
  assert.equal(firstBall.score.legal, 0);
});