import WebSocket from "ws";
import assert from "node:assert/strict";

// ========================================
// DISTRIBUTED TEST CONFIGURATION
// ========================================

const SERVER_1 = "http://localhost:5000";
const SERVER_2 = "http://localhost:5001";

const MATCH_ID = "demo";
const BALL_COUNT = 10;
const TEST_TIMEOUT = 90000;

// ========================================
// TEST STATE
// ========================================

const clients = [];

let failure = null;
let baseline = null;

// ========================================
// WAIT HELPER
// ========================================

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// ========================================
// CHECK SERVER HEALTH
// ========================================

async function checkHealth(baseUrl) {
  const response = await fetch(
    `${baseUrl}/api/health`,
    {
      signal: AbortSignal.timeout(10000),
    }
  );

  assert.ok(
    response.ok,
    `Health check failed for ${baseUrl}`
  );

  const data = await response.json();

  assert.equal(
    data.status,
    "ok",
    `Server unhealthy: ${baseUrl}`
  );

  console.log(`${baseUrl} - Healthy`);
}

// ========================================
// GET CURRENT MATCH SEQUENCE
// ========================================

async function getLatestSequence() {
  const response = await fetch(
    `${SERVER_1}/api/matches/${MATCH_ID}`,
    {
      signal: AbortSignal.timeout(15000),
    }
  );

  assert.ok(
    response.ok,
    "Unable to fetch match state"
  );

  const data = await response.json();

  const seq = data.match.seq;

  assert.ok(
    Number.isSafeInteger(seq) && seq >= 0,
    "Invalid match sequence"
  );

  return seq;
}

// ========================================
// CREATE WEBSOCKET CLIENT
// ========================================

function createClient(name, baseUrl, since) {
  return new Promise((resolve, reject) => {
    const wsUrl = baseUrl.replace(/^http/, "ws");

    const socket = new WebSocket(
      `${wsUrl}/ws?matchId=${MATCH_ID}&since=${since}`
    );

    const client = {
      name,
      socket,
      lastSeq: since,
      balls: new Map(),
      overEvents: new Map(),
      closing: false,
    };

    clients.push(client);

    const timer = setTimeout(() => {
      socket.terminate();

      reject(
        new Error(`${name} connection timeout`)
      );
    }, 20000);

    // Connection established

    socket.on("open", () => {
      clearTimeout(timer);

      console.log(`${name} connected`);

      resolve(client);
    });

    // Receive WebSocket events

    socket.on("message", (raw) => {
      const receivedAt = Date.now();

      try {
        const event = JSON.parse(
          raw.toString()
        );

        if (event.matchId !== MATCH_ID) {
          return;
        }

        // Validate ball delivery

        if (event.type === "ball") {
          assert.equal(
            event.seq,
            client.lastSeq + 1,
            `${name} missing, duplicate or unordered ball`
          );

          client.lastSeq = event.seq;

          const runs =
            event.score?.runs ?? event.totalRuns;

          const wickets =
            event.score?.wickets ?? event.totalWickets;

          assert.ok(
            Number.isInteger(runs) &&
              Number.isInteger(wickets),
            `${name} invalid score at ${event.seq}`
          );

          client.balls.set(event.seq, {
            seq: event.seq,
            runs,
            wickets,
            receivedAt,
          });

          console.log(
            `[${name}] Ball ${event.seq} | ` +
            `Score ${runs}/${wickets}`
          );
        }

        // Verify Redis-forwarded over events

        if (event.type === "overCompleted") {
          assert.ok(
            Number.isSafeInteger(event.seq),
            `${name} invalid over sequence`
          );

          assert.ok(
            !client.overEvents.has(event.seq),
            `${name} duplicate over event`
          );

          client.overEvents.set(event.seq, {
            seq: event.seq,
            round: event.round,
            innings: event.innings,
            over: event.over,
            runs: event.runs,
          });

          console.log(
            `[${name}] Over completed | ` +
            `Sequence ${event.seq}`
          );
        }
      } catch (error) {
        failure ??= error;
      }
    });

    // Connection errors

    socket.on("error", (error) => {
      clearTimeout(timer);

      failure ??= error;

      reject(error);
    });

    // Unexpected disconnection

    socket.on("close", () => {
      clearTimeout(timer);

      if (!client.closing) {
        const error = new Error(
          `${name} disconnected unexpectedly`
        );

        failure ??= error;

        reject(error);
      }
    });
  });
}

// ========================================
// WAIT FOR REQUIRED EVENTS
// ========================================

async function waitUntil(
  condition,
  timeout,
  message
) {
  const start = Date.now();

  while (!condition()) {
    if (failure) {
      throw failure;
    }

    if (Date.now() - start > timeout) {
      throw new Error(message);
    }

    await sleep(50);
  }

  if (failure) {
    throw failure;
  }
}

// ========================================
// COMPARE SERVER DELIVERIES
// ========================================

function compareDeliveries(server1, server2) {
  const results = [];

  for (let i = 1; i <= BALL_COUNT; i++) {
    const seq = baseline + i;

    const ball1 = server1.balls.get(seq);
    const ball2 = server2.balls.get(seq);

    assert.ok(
      ball1 && ball2,
      `Missing delivery ${seq}`
    );

    assert.equal(
      ball1.seq,
      ball2.seq,
      `Sequence mismatch at ${seq}`
    );

    assert.equal(
      ball1.runs,
      ball2.runs,
      `Runs mismatch at ${seq}`
    );

    assert.equal(
      ball1.wickets,
      ball2.wickets,
      `Wickets mismatch at ${seq}`
    );

    const difference = Math.abs(
      ball2.receivedAt - ball1.receivedAt
    );

    results.push({
      Sequence: seq,

      "Server 1":
        `${ball1.runs}/${ball1.wickets}`,

      "Server 2":
        `${ball2.runs}/${ball2.wickets}`,

      "Arrival Difference": `${difference} ms`,

      Status: "PASS",
    });
  }

  console.log("\nDelivery comparison");

  console.table(results);
}

// ========================================
// VERIFY REDIS PUB/SUB EVENTS
// ========================================

function verifyRedisEvents(server1, server2) {
  const endSeq = baseline + BALL_COUNT;

  const overSequences = [
    ...new Set([
      ...server1.overEvents.keys(),
      ...server2.overEvents.keys(),
    ]),
  ].filter(
    (seq) => seq > baseline && seq <= endSeq
  );

  assert.ok(
    overSequences.length > 0,
    "No over-completion events received"
  );

  for (const seq of overSequences) {
    const event1 = server1.overEvents.get(seq);
    const event2 = server2.overEvents.get(seq);

    assert.ok(
      event1 && event2,
      `Missing over-completion event ${seq}`
    );

    assert.deepEqual(
      event1,
      event2,
      `Over event mismatch at ${seq}`
    );
  }

  console.log(
    `Matching over events: ${overSequences.length}`
  );

  console.log(
    "Cross-server over event forwarding verified"
  );
}

// ========================================
// CLOSE CONNECTIONS
// ========================================

function cleanup() {
  for (const client of clients) {
    client.closing = true;

    if (
      client.socket.readyState !==
      WebSocket.CLOSED
    ) {
      client.socket.terminate();
    }
  }
}

// ========================================
// RUN DISTRIBUTED TEST
// ========================================

async function runDistributedTest() {
  try {
    console.log(
      "========================================"
    );

    console.log(
      "KRIKBUZZ LIVE - DISTRIBUTED TEST"
    );

    console.log(
      "========================================"
    );

    // Check both servers

    await Promise.all([
      checkHealth(SERVER_1),
      checkHealth(SERVER_2),
    ]);

    // Get common starting sequence

    const startSeq = await getLatestSequence();

    console.log(
      `Starting sequence: ${startSeq}`
    );

    // Connect to both servers

    const [server1, server2] =
      await Promise.all([
        createClient(
          "Server 1",
          SERVER_1,
          startSeq
        ),

        createClient(
          "Server 2",
          SERVER_2,
          startSeq
        ),
      ]);

    // Wait for initial delivery

    console.log("\nWaiting for warm-up...");

    await waitUntil(
      () =>
        server1.lastSeq > startSeq &&
        server2.lastSeq > startSeq,

      30000,

      "Client warm-up timeout"
    );

    // Set common measurement baseline

    baseline = Math.max(
      server1.lastSeq,
      server2.lastSeq
    );

    console.log(
      `Measurement starts after ${baseline}`
    );

    console.log(
      `\nComparing ${BALL_COUNT} deliveries...`
    );

    // Wait for deliveries

    await waitUntil(
      () =>
        server1.lastSeq >= baseline + BALL_COUNT &&
        server2.lastSeq >= baseline + BALL_COUNT,

      TEST_TIMEOUT,

      "Distributed delivery timeout"
    );

    // Allow outstanding over events to arrive

    await sleep(2000);

    if (failure) {
      throw failure;
    }

    // Compare deliveries

    compareDeliveries(server1, server2);

    // Verify Redis-specific events

    verifyRedisEvents(server1, server2);

    console.log(
      "\n========================================"
    );

    console.log("DISTRIBUTED TEST RESULTS");

    console.log(
      "========================================"
    );

    console.table({
      "Backend Servers": 2,

      "WebSocket Clients": 2,

      "Balls Compared": BALL_COUNT,

      "Matching Scores": BALL_COUNT,

      "Missing Deliveries": 0,

      "Duplicate Deliveries": 0,

      "Sequence Consistency": "PASS",

      "Score Synchronization": "PASS",

      "Cross-server Over Events": "PASS",
    });

    console.log(
      "========================================"
    );

    console.log("DISTRIBUTED TEST PASSED");

    console.log(
      "========================================"
    );
  } catch (error) {
    console.error(
      "\nDISTRIBUTED TEST FAILED:",
      error.message
    );

    process.exitCode = 1;
  } finally {
    cleanup();
  }
}

await runDistributedTest();