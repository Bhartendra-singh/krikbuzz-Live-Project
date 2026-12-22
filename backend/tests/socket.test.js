import "dotenv/config";

import http from "node:http";

import {
  test,
  before,
  after,
} from "node:test";

import assert from "node:assert/strict";

import WebSocket from "ws";

// ========================================
// TEST ENVIRONMENT CONFIGURATION
// ========================================

process.env.NODE_ENV = "test";
process.env.REDIS_URL = "";
process.env.AI_API_KEY = "";
process.env.AI_AUTO_COMMENTARY = "false";

// ========================================
// IMPORT APPLICATION MODULES
// ========================================

const { default: app } = await import(
  "../app.js"
);

const { default: prisma } = await import(
  "../config/db.js"
);

const {
  initializeWebSocket,
  closeWebSocket,
  broadcastEvent,
  getConnectedClients,
} = await import(
  "../services/socketService.js"
);

// ========================================
// TEST CONFIGURATION
// ========================================

let server;

let WS_URL;

let latestSeq;

const activeSockets = new Set();

const TIMEOUT = 15000;

// ========================================
// CREATE WEBSOCKET CLIENT
// ========================================

function createClient(
  since = 0,
  matchId = "demo",
  path = "/ws"
) {
  const socket = new WebSocket(
    `${WS_URL}${path}?matchId=${matchId}&since=${since}`
  );

  activeSockets.add(socket);

  socket.on("close", () => {
    activeSockets.delete(socket);
  });

  // Prevent unhandled connection errors

  socket.on("error", () => {});

  return socket;
}

// ========================================
// WAIT FOR CONNECTION
// ========================================

function waitForConnection(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.terminate();

      reject(
        new Error("Connection timeout")
      );
    }, TIMEOUT);

    socket.once("open", () => {
      clearTimeout(timer);
      resolve();
    });

    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

// ========================================
// COLLECT WEBSOCKET EVENTS
// ========================================

function collectEvents(
  socket,
  count,
  eventType = "ball"
) {
  return new Promise((resolve, reject) => {
    const events = [];

    const cleanup = () => {
      clearTimeout(timer);

      socket.off("message", onMessage);
      socket.off("error", onError);
      socket.off("close", onClose);
    };

    const onMessage = (data) => {
      try {
        const event = JSON.parse(
          data.toString()
        );

        if (event.type !== eventType) {
          return;
        }

        events.push(event);

        if (events.length === count) {
          cleanup();

          resolve(events);
        }

      } catch (error) {
        cleanup();

        reject(error);
      }
    };

    const onError = (error) => {
      cleanup();

      reject(error);
    };

    const onClose = () => {
      cleanup();

      reject(
        new Error("Socket closed unexpectedly")
      );
    };

    const timer = setTimeout(() => {
      cleanup();

      reject(
        new Error(
          `Expected ${count} events, received ${events.length}`
        )
      );
    }, TIMEOUT);

    socket.on("message", onMessage);
    socket.once("error", onError);
    socket.once("close", onClose);
  });
}

// ========================================
// CHECK REJECTED CONNECTION
// ========================================

function expectRejection(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.terminate();

      reject(
        new Error("Expected connection rejection")
      );
    }, TIMEOUT);

    socket.once(
      "unexpected-response",
      (request, response) => {
        clearTimeout(timer);

        const status = response.statusCode;

        response.resume();

        socket.terminate();

        resolve(status);
      }
    );

    socket.once("open", () => {
      clearTimeout(timer);

      socket.close();

      reject(
        new Error("Invalid connection accepted")
      );
    });
  });
}

// ========================================
// CREATE SYNTHETIC LIVE BALL
// ========================================

function createBallEvent(seq) {
  return {
    type: "ball",

    matchId: "demo",

    seq,

    runs: 4,

    wicket: false,

    legal: true,

    at: Date.now(),
  };
}

// ========================================
// BEFORE ALL TESTS
// ========================================

before(async () => {
  await prisma.$connect();

  const match = await prisma.match.findUnique({
    where: {
      id: "demo",
    },
  });

  if (!match || match.lastSeq < 10) {
    throw new Error(
      "At least 10 stored deliveries are required"
    );
  }

  latestSeq = match.lastSeq;

  server = http.createServer(app);

  await initializeWebSocket(server);

  await new Promise((resolve, reject) => {
    server.once("error", reject);

    server.listen(
      0,
      "127.0.0.1",
      resolve
    );
  });

  const port = server.address().port;

  WS_URL = `ws://127.0.0.1:${port}`;

  console.log("WebSocket test server started");

  console.log(
    `Latest database sequence: ${latestSeq}`
  );
});

// ========================================
// TEST 1 - WEBSOCKET CONNECTION
// ========================================

test("Client should connect successfully", async () => {
  const socket = createClient(latestSeq);

  try {
    await waitForConnection(socket);

    assert.equal(
      socket.readyState,
      WebSocket.OPEN
    );

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 2 - INVALID MATCH ID
// ========================================

test("Invalid match should be rejected", async () => {
  const socket = createClient(
    0,
    "invalid-match"
  );

  const status = await expectRejection(socket);

  assert.equal(status, 404);
});

// ========================================
// TEST 3 - INVALID ENDPOINT
// ========================================

test("Invalid WebSocket path should return 404", async () => {
  const socket = createClient(
    0,
    "demo",
    "/invalid"
  );

  const status = await expectRejection(socket);

  assert.equal(status, 404);
});

// ========================================
// TEST 4 - NEGATIVE SEQUENCE
// ========================================

test("Negative sequence should be rejected", async () => {
  const socket = createClient(-5);

  const status = await expectRejection(socket);

  assert.equal(status, 400);
});

// ========================================
// TEST 5 - INVALID SEQUENCE FORMAT
// ========================================

test("Non-numeric sequence should be rejected", async () => {
  const socket = createClient("abc");

  const status = await expectRejection(socket);

  assert.equal(status, 400);
});

// ========================================
// TEST 6 - FUTURE SEQUENCE
// ========================================

test("Future sequence should be rejected", async () => {
  const socket = createClient(
    latestSeq + 1000
  );

  const status = await expectRejection(socket);

  assert.equal(status, 400);
});

// ========================================
// TEST 7 - MISSED BALL REPLAY
// ========================================

test("Client should receive all missed balls", async () => {
  const since = latestSeq - 5;

  const socket = createClient(since);

  try {
    const balls = await collectEvents(
      socket,
      5
    );

    assert.equal(balls.length, 5);

    assert.equal(
      balls[0].seq,
      since + 1
    );

    assert.equal(
      balls[4].seq,
      latestSeq
    );

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 8 - CORRECT SEQUENCE ORDER
// ========================================

test("Replay should preserve sequence order", async () => {
  const since = latestSeq - 10;

  const socket = createClient(since);

  try {
    const balls = await collectEvents(
      socket,
      10
    );

    for (let i = 0; i < balls.length; i++) {
      assert.equal(
        balls[i].seq,
        since + i + 1
      );
    }

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 9 - DUPLICATE PREVENTION
// ========================================

test("Replay should not contain duplicate sequences", async () => {
  const socket = createClient(
    latestSeq - 10
  );

  try {
    const balls = await collectEvents(
      socket,
      10
    );

    const sequences = balls.map(
      (ball) => ball.seq
    );

    const uniqueSequences = new Set(
      sequences
    );

    assert.equal(
      uniqueSequences.size,
      10
    );

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 10 - BALL MESSAGE STRUCTURE
// ========================================

test("Ball event should follow required contract", async () => {
  const socket = createClient(
    latestSeq - 1
  );

  try {
    const [ball] = await collectEvents(
      socket,
      1
    );

    assert.equal(ball.type, "ball");

    assert.equal(ball.matchId, "demo");

    assert.ok(Number.isInteger(ball.seq));

    assert.equal(typeof ball.runs, "number");

    assert.equal(typeof ball.legal, "boolean");

    assert.equal(typeof ball.wicket, "boolean");

    assert.ok(ball.score);

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 11 - MULTIPLE CLIENTS
// ========================================

test("Five clients should receive identical deliveries", async () => {
  const sockets = [];

  const promises = [];

  try {
    for (let i = 0; i < 5; i++) {
      const socket = createClient(
        latestSeq - 3
      );

      sockets.push(socket);

      promises.push(
        collectEvents(socket, 3)
      );
    }

    const results = await Promise.all(
      promises
    );

    const expected = results[0].map(
      (ball) => ball.seq
    );

    for (const balls of results) {
      assert.deepEqual(
        balls.map((ball) => ball.seq),
        expected
      );
    }

    assert.ok(
      getConnectedClients("demo") >= 5
    );

  } finally {
    sockets.forEach(
      (socket) => socket.close()
    );
  }
});

// ========================================
// TEST 12 - LIVE BROADCAST
// ========================================

test("Live ball should reach connected client", async () => {

  const match = await prisma.match.findUnique({
    where: {
      id: "demo",
    },

    select: {
      lastSeq: true,
    },
  });

  assert.ok(match);

  const currentSeq = match.lastSeq;

  const socket = createClient(currentSeq);

  try {
    await waitForConnection(socket);

    const received = collectEvents(
      socket,
      1
    );

    const testBall = {
      ...createBallEvent(currentSeq + 1),
      testEventId: "live-broadcast-test",
    };

    broadcastEvent(testBall);

    const [ball] = await received;

    assert.equal(ball.type, "ball");

    assert.equal(ball.matchId, "demo");

    assert.equal(ball.seq, currentSeq + 1);

    assert.equal(
      ball.testEventId,
      testBall.testEventId,
      "Received another delivery before the test event"
    );

    assert.equal(ball.runs, 4);

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 13 - LIVE DUPLICATE PREVENTION
// ========================================

test("Duplicate live balls should be ignored", async () => {
  const socket = createClient(latestSeq);

  try {
    await waitForConnection(socket);

    const received = collectEvents(
      socket,
      2
    );

    broadcastEvent(
      createBallEvent(latestSeq + 1)
    );

    broadcastEvent(
      createBallEvent(latestSeq + 1)
    );

    broadcastEvent(
      createBallEvent(latestSeq + 2)
    );

    const balls = await received;

    assert.deepEqual(
      balls.map((ball) => ball.seq),
      [latestSeq + 1, latestSeq + 2]
    );

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 14 - REPLAY BEFORE LIVE DELIVERY
// ========================================

test("Missed balls should arrive before live balls", async () => {
  const socket = createClient(
    latestSeq - 5
  );

  try {
    const received = collectEvents(
      socket,
      6
    );

    await waitForConnection(socket);

    broadcastEvent(
      createBallEvent(latestSeq + 1)
    );

    const balls = await received;

    for (let i = 0; i < 6; i++) {
      assert.equal(
        balls[i].seq,
        latestSeq - 4 + i
      );
    }

  } finally {
    socket.close();
  }
});

// ========================================
// TEST 15 - CHAT BROADCAST
// ========================================

test("Chat events should reach connected clients", async () => {
  const socket = createClient(latestSeq);

  try {
    await waitForConnection(socket);

    const received = collectEvents(
      socket,
      1,
      "chat"
    );

    broadcastEvent({
      type: "chat",
      matchId: "demo",

      message: {
        text: "Amazing six!",
        name: "Test User",
      },
    });

    const [event] = await received;

    assert.equal(event.type, "chat");

    assert.equal(
      event.message.text,
      "Amazing six!"
    );

  } finally {
    socket.close();
  }
});

// ========================================
// AFTER ALL TESTS
// ========================================

after(async () => {
  for (const socket of activeSockets) {
    socket.terminate();
  }

  closeWebSocket();

  if (server?.listening) {
    await new Promise((resolve) => {
      server.close(resolve);
    });
  }

  await prisma.$disconnect();

  console.log(
    "WebSocket test server closed"
  );
});