import "dotenv/config";

import WebSocket from "ws";

import assert from "node:assert/strict";

// ========================================
// LOAD TEST CONFIGURATION
// ========================================

const CLIENT_COUNT = 50;

const BALL_COUNT = 5;

const MAX_LATENCY = 1000;

const TEST_TIMEOUT = 90000;

const BASE_URL = (
  process.env.LOAD_TEST_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

const WS_URL = BASE_URL.replace(
  /^http/,
  "ws"
);

// ========================================
// TEST STATE
// ========================================

const clients = [];

const latencies = [];

let baseline = null;

let failure = null;

// ========================================
// FETCH CURRENT MATCH SEQUENCE
// ========================================

async function getLatestSequence() {
  const response = await fetch(
    `${BASE_URL}/api/matches/demo`,
    {
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Match API returned ${response.status}`
    );
  }

  const data = await response.json();

  const seq = data.match.seq;

  assert.ok(
    Number.isInteger(seq),
    "Invalid match sequence"
  );

  return seq;
}

// ========================================
// WAIT HELPER
// ========================================

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// ========================================
// CREATE WEBSOCKET CLIENT
// ========================================

function createClient(id, since) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(
      `${WS_URL}/ws?matchId=demo&since=${since}`
    );

    const client = {
      id,
      socket,
      lastSeq: since,
      received: [],
      ready: false,
      closing: false,
    };

    clients.push(client);

    const timer = setTimeout(() => {
      socket.terminate();

      reject(
        new Error(
          `Client ${id} connection timeout`
        )
      );
    }, 30000);

    // Connection established

    socket.on("open", () => {
      clearTimeout(timer);

      resolve(client);
    });

    // Receive live deliveries

    socket.on("message", (raw) => {
      const receivedAt = Date.now();

      try {
        const event = JSON.parse(
          raw.toString()
        );

        // Ignore unrelated events

        if (event.type !== "ball") {
          return;
        }

        // Validate delivery sequence

        assert.equal(
          event.seq,
          client.lastSeq + 1,
          `Sequence error for client ${id}`
        );

        client.lastSeq = event.seq;

        client.ready = true;

        // Ignore warm-up deliveries

        if (
          baseline === null ||
          event.seq <= baseline ||
          event.seq > baseline + BALL_COUNT
        ) {
          return;
        }

        // Validate event timestamp

        assert.ok(
          Number.isFinite(event.at),
          "Missing delivery timestamp"
        );

        // Calculate end-to-end latency

        const latency = receivedAt - event.at;

        if (latency < 0) {
          throw new Error(
            "Clock mismatch detected"
          );
        }

        client.received.push({
          seq: event.seq,
          latency,
        });

        latencies.push(latency);

      } catch (error) {
        failure ??= error;
      }
    });

    // Handle connection errors

    socket.on("error", (error) => {
      clearTimeout(timer);

      failure ??= error;

      reject(error);
    });

    // Handle unexpected disconnection

    socket.on("close", () => {
      clearTimeout(timer);

      if (!client.closing) {
        failure ??= new Error(
          `Client ${id} disconnected unexpectedly`
        );
      }
    });
  });
}

// ========================================
// WAIT UNTIL CONDITION IS SATISFIED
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
// CALCULATE PERCENTILE
// ========================================

function percentile(values, percentage) {
  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const index = Math.max(
    0,
    Math.ceil(
      (percentage / 100) * sorted.length
    ) - 1
  );

  return sorted[index];
}

// ========================================
// RECONNECT AND REPLAY TEST
// ========================================

async function testReconnect(lastSeq) {
  console.log(
    "\nTesting reconnect and missed ball replay..."
  );

  const since = lastSeq - 3;

  await new Promise((resolve, reject) => {
    const socket = new WebSocket(
      `${WS_URL}/ws?matchId=demo&since=${since}`
    );

    const received = [];

    const timer = setTimeout(() => {
      socket.terminate();

      reject(
        new Error("Reconnect replay timeout")
      );
    }, 15000);

    socket.on("message", (raw) => {
      try {
        const event = JSON.parse(
          raw.toString()
        );

        if (event.type !== "ball") {
          return;
        }

        assert.equal(
          event.seq,
          since + received.length + 1
        );

        received.push(event.seq);

        if (received.length === 4) {
          clearTimeout(timer);

          console.log(
            "Replay sequences:",
            received
          );

          console.log(
            "Reconnect replay successful"
          );

          socket.close();

          resolve();
        }

      } catch (error) {
        clearTimeout(timer);

        socket.terminate();

        reject(error);
      }
    });

    socket.on("error", (error) => {
      clearTimeout(timer);

      reject(error);
    });

    socket.on("close", () => {
      clearTimeout(timer);

      if (received.length < 4) {
        reject(
          new Error(
            "Disconnected before replay completed"
          )
        );
      }
    });
  });
}

// ========================================
// DISPLAY PERFORMANCE RESULTS
// ========================================

function displayResults() {
  const totalEvents = latencies.length;

  const expectedEvents =
    CLIENT_COUNT * BALL_COUNT;

  const average =
    latencies.reduce(
      (sum, value) => sum + value,
      0
    ) / totalEvents;

  const minimum = Math.min(...latencies);

  const maximum = Math.max(...latencies);

  const p50 = percentile(latencies, 50);

  const p95 = percentile(latencies, 95);

  const p99 = percentile(latencies, 99);

  const successfulDeliveries =
    latencies.filter(
      (latency) => latency < MAX_LATENCY
    ).length;

  const successRate =
    (
      (successfulDeliveries / expectedEvents) *
      100
    ).toFixed(2);

  console.log(
    "\n========================================"
  );

  console.log("KRIKBUZZ LIVE - LOAD TEST RESULTS");

  console.log(
    "========================================"
  );

  console.table({
    "Concurrent Clients": CLIENT_COUNT,

    "Balls Tested": BALL_COUNT,

    "Expected Deliveries": expectedEvents,

    "Received Deliveries": totalEvents,

    "Missing Deliveries":
      expectedEvents - totalEvents,

    "Minimum Latency": `${minimum} ms`,

    "Average Latency": `${average.toFixed(2)} ms`,

    "Maximum Latency": `${maximum} ms`,

    "P50 Latency": `${p50} ms`,

    "P95 Latency": `${p95} ms`,

    "P99 Latency": `${p99} ms`,

    "Under 1 Second": successfulDeliveries,

    "Delivery Success Rate": `${successRate}%`,
  });

  // Verify complete delivery

  assert.equal(
    totalEvents,
    expectedEvents,
    "Missing delivery events"
  );

  // Verify company latency requirement

  assert.ok(
    maximum < MAX_LATENCY,
    `Maximum latency ${maximum}ms exceeds the limit`
  );

  console.log(
    "All deliveries received within 1 second"
  );
}

// ========================================
// MAIN LOAD TEST
// ========================================

async function runLoadTest() {
  try {
    console.log(
      "========================================"
    );

    console.log("KRIKBUZZ LIVE - LOAD TEST");

    console.log(
      "========================================"
    );

    console.log(`Target Server: ${BASE_URL}`);

    console.log(
      `Concurrent Clients: ${CLIENT_COUNT}`
    );

    console.log(`Balls to Test: ${BALL_COUNT}`);

    // STEP 1 - Fetch current sequence

    const startSeq = await getLatestSequence();

    console.log(
      `Starting Sequence: ${startSeq}`
    );

    // STEP 2 - Connect all clients

    console.log(
      "\nConnecting WebSocket clients..."
    );

    await Promise.all(
      Array.from(
        { length: CLIENT_COUNT },

        (_, index) =>
          createClient(index + 1, startSeq)
      )
    );

    console.log(
      `${CLIENT_COUNT} clients connected successfully`
    );

    // STEP 3 - Wait for all clients
    // to receive their first ball

    console.log(
      "Waiting for client warm-up..."
    );

    await waitUntil(
      () =>
        clients.every(
          (client) => client.ready
        ),

      30000,

      "Client warm-up timed out"
    );

    // Use a shared sequence baseline

    baseline = Math.max(
      ...clients.map(
        (client) => client.lastSeq
      )
    );

    console.log(
      `Measurement starts after sequence ${baseline}`
    );

    // STEP 4 - Collect five live deliveries
    // from every connected client

    console.log(
      "\nMeasuring live delivery latency..."
    );

    await waitUntil(
      () =>
        clients.every(
          (client) =>
            client.received.length === BALL_COUNT
        ),

      TEST_TIMEOUT,

      "Not all clients received the required deliveries"
    );

    // STEP 5 - Verify sequence consistency

    const expectedSequences = Array.from(
      { length: BALL_COUNT },

      (_, index) => baseline + index + 1
    );

    for (const client of clients) {
      const actualSequences =
        client.received.map(
          (event) => event.seq
        );

      assert.deepEqual(
        actualSequences,
        expectedSequences,
        `Sequence mismatch for client ${client.id}`
      );
    }

    console.log(
      "All clients received identical sequences"
    );

    // STEP 6 - Display performance

    displayResults();

    // STEP 7 - Close load test clients

    for (const client of clients) {
      client.closing = true;

      client.socket.close();
    }

    // STEP 8 - Test reconnect replay

    await testReconnect(
      baseline + BALL_COUNT
    );

    console.log(
      "\n========================================"
    );

    console.log("LOAD TEST PASSED");

    console.log(
      "========================================"
    );

  } catch (error) {
    console.error(
      "\nLOAD TEST FAILED:",
      error.message
    );

    process.exitCode = 1;

  } finally {
    // Cleanup all WebSocket connections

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
}

// ========================================
// EXECUTE LOAD TEST
// ========================================

await runLoadTest();