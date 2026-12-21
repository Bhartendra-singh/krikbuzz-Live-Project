import { WebSocketServer, WebSocket } from "ws";

import {
  MATCH_ID,
  getBallsSince,
  getMatchById,
} from "./matchService.js";

import {
  simulatorEvents,
} from "./simulatorService.js";

// ========================================
// WEBSOCKET CONFIGURATION
// ========================================

const HEARTBEAT_INTERVAL = 20000;

const REPLAY_BATCH_SIZE = 250;

const MAX_BUFFER_SIZE = 4 * 1024 * 1024;

const MAX_QUEUE_SIZE = 1000;

// ========================================
// CREATE WEBSOCKET SERVER
// ========================================

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 1024,
});

let heartbeatTimer = null;
let initialized = false;

// ========================================
// VALIDATE SEQUENCE NUMBER
// ========================================

function isValidSequence(value) {
  return (
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 2147483647
  );
}

// ========================================
// SEND EVENT TO A SINGLE CLIENT
// ========================================

function sendEvent(client, event) {
  if (client.readyState !== WebSocket.OPEN) {
    return false;
  }

  // Prevent excessive memory usage
  // caused by slow clients

  if (client.bufferedAmount > MAX_BUFFER_SIZE) {
    client.terminate();
    return false;
  }

  try {
    client.send(JSON.stringify(event));

    // Update latest sent ball sequence

    if (event.type === "ball") {
      client.lastSeq = event.seq;
    }

    return true;

  } catch (error) {
    console.error(
      "WebSocket send error:",
      error.message
    );

    client.terminate();

    return false;
  }
}

// ========================================
// QUEUE EVENTS DURING REPLAY
// ========================================

function queueEvent(client, event) {
  if (client.pendingEvents.length >= MAX_QUEUE_SIZE) {
    client.terminate();
    return;
  }

  client.pendingEvents.push(event);
}

// ========================================
// REPLAY MISSED DELIVERIES
// ========================================

async function replayMissedBalls(client) {
  if (client.isReplaying) {
    return;
  }

  client.isReplaying = true;

  try {
    while (client.readyState === WebSocket.OPEN) {
      const balls = await getBallsSince(
        client.matchId,
        client.lastSeq,
        REPLAY_BATCH_SIZE
      );

      if (balls.length === 0) {
        break;
      }

      for (const ball of balls) {
        // Prevent duplicate delivery

        if (ball.seq <= client.lastSeq) {
          continue;
        }

        // Ensure correct sequence order

        if (ball.seq !== client.lastSeq + 1) {
          throw new Error(
            "Missing sequence in stored deliveries"
          );
        }

        const sent = sendEvent(client, ball);

        if (!sent) {
          return;
        }
      }

      // No more replay batches remaining

      if (balls.length < REPLAY_BATCH_SIZE) {
        break;
      }

      // Allow other clients to be processed

      await new Promise((resolve) => {
        setImmediate(resolve);
      });
    }

    client.isReplaying = false;

    // Deliver events received during replay

    const pendingEvents =
      client.pendingEvents.splice(0);

    for (const event of pendingEvents) {
      deliverEvent(client, event);
    }

  } catch (error) {
    console.error(
      "WebSocket replay error:",
      error.message
    );

    client.terminate();

  } finally {
    if (client.readyState !== WebSocket.OPEN) {
      client.isReplaying = false;
    }
  }
}

// ========================================
// DELIVER EVENT WITH ORDERING
// ========================================

function deliverEvent(client, event) {
  if (client.readyState !== WebSocket.OPEN) {
    return;
  }

  // Store incoming live events during replay

  if (client.isReplaying) {
    queueEvent(client, event);
    return;
  }

  if (event.type === "ball") {

    // Ignore duplicate or older balls

    if (event.seq <= client.lastSeq) {
      return;
    }

    // Detect missing deliveries

    if (event.seq > client.lastSeq + 1) {
      queueEvent(client, event);

      void replayMissedBalls(client);

      return;
    }
  }

  sendEvent(client, event);
}

// ========================================
// BROADCAST TO ALL MATCH CLIENTS
// ========================================

export function broadcastEvent(event) {
  for (const client of wss.clients) {
    if (
      client.readyState === WebSocket.OPEN &&
      client.matchId === event.matchId
    ) {
      deliverEvent(client, event);
    }
  }
}

// ========================================
// HANDLE NEW WEBSOCKET CONNECTION
// ========================================

function handleConnection(
  client,
  matchId,
  since
) {
  // Client-specific information

  client.matchId = matchId;

  client.lastSeq = since;

  client.isAlive = true;

  client.isReplaying = false;

  client.pendingEvents = [];

  // ======================================
  // HANDLE CLIENT HEARTBEAT
  // ======================================

  client.on("pong", () => {
    client.isAlive = true;
  });

  // ======================================
  // HANDLE DISCONNECTION
  // ======================================

  client.on("close", () => {
    client.pendingEvents = [];

    if (process.env.NODE_ENV === "development") {
      console.log(
        `Client disconnected | Match: ${matchId}`
      );

      console.log(
        `Connected clients: ${wss.clients.size}`
      );
    }
  });

  // ======================================
  // HANDLE CLIENT ERRORS
  // ======================================

  client.on("error", (error) => {
    console.error(
      "WebSocket client error:",
      error.message
    );

    client.terminate();
  });

  // ======================================
  // CONNECTION LOGGING
  // ======================================

  if (process.env.NODE_ENV === "development") {
    console.log(
      `Client connected | Match: ${matchId}`
    );

    console.log(
      `Last received sequence: ${since}`
    );

    console.log(
      `Connected clients: ${wss.clients.size}`
    );
  }

  // Replay missed deliveries before live events

  void replayMissedBalls(client);
}

// ========================================
// HEARTBEAT MECHANISM
// ========================================

function startHeartbeat() {
  heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {

      // Remove inactive connections

      if (!client.isAlive) {
        client.terminate();
        continue;
      }

      if (client.readyState === WebSocket.OPEN) {
        client.isAlive = false;

        client.ping();
      }
    }
  }, HEARTBEAT_INTERVAL);

  heartbeatTimer.unref();
}

// ========================================
// REJECT INVALID CONNECTION
// ========================================

function rejectConnection(socket, status) {
  socket.end(
    `HTTP/1.1 ${status}\r\n` +
    "Connection: close\r\n" +
    "Content-Length: 0\r\n\r\n"
  );
}

// ========================================
// REGISTER SIMULATOR EVENTS
// ========================================

function registerSimulatorEvents() {
  // Live delivery

  simulatorEvents.on("ball", (ball) => {
    broadcastEvent(ball);
  });

  // Over completed

  simulatorEvents.on(
    "overCompleted",
    (ball) => {
      broadcastEvent({
        type: "overCompleted",

        matchId: ball.matchId,

        round: ball.round,

        innings: ball.innings,

        over: ball.over,

        runs: ball.overRuns,

        seq: ball.seq,
      });
    }
  );

  // Wicket notification

  simulatorEvents.on("wicket", (ball) => {
    broadcastEvent({
      type: "wicket",

      matchId: ball.matchId,

      seq: ball.seq,

      batsman: ball.batter,

      bowler: ball.bowler,

      score: {
        runs: ball.score.runs,
        wickets: ball.score.wickets,
      },
    });
  });

  // Innings completed

  simulatorEvents.on(
    "inningsCompleted",
    (ball) => {
      broadcastEvent({
        type: "inningsCompleted",

        matchId: ball.matchId,

        round: ball.round,

        innings: ball.innings,

        seq: ball.seq,

        score: ball.score,
      });
    }
  );

  // Match completed

  simulatorEvents.on(
    "matchCompleted",
    (ball) => {
      broadcastEvent({
        type: "matchCompleted",

        matchId: ball.matchId,

        round: ball.round,

        seq: ball.seq,

        result: ball.score.result,
      });
    }
  );
}

// ========================================
// INITIALIZE WEBSOCKET SERVER
// ========================================

export function initializeWebSocket(server) {
  if (initialized) {
    return;
  }

  initialized = true;

  server.on(
    "upgrade",
    async (request, socket, head) => {
      socket.on("error", () => {
        socket.destroy();
      });

      try {
        const url = new URL(
          request.url,
          "http://localhost"
        );

        const matchId =
          url.searchParams.get("matchId");

        const sinceParam =
          url.searchParams.get("since") ?? "0";

        // Validate endpoint

        if (url.pathname !== "/ws") {
          rejectConnection(
            socket,
            "404 Not Found"
          );

          return;
        }

        // Validate match ID

        if (matchId !== MATCH_ID) {
          rejectConnection(
            socket,
            "404 Not Found"
          );

          return;
        }

        // Validate sequence format

        if (!/^\d+$/.test(sinceParam)) {
          rejectConnection(
            socket,
            "400 Bad Request"
          );

          return;
        }

        const since = Number(sinceParam);

        if (!isValidSequence(since)) {
          rejectConnection(
            socket,
            "400 Bad Request"
          );

          return;
        }

        // Prevent invalid future sequences

        if (since > 0) {
          const match = await getMatchById(
            matchId
          );

          if (!match || since > match.lastSeq) {
            rejectConnection(
              socket,
              "400 Bad Request"
            );

            return;
          }
        }

        if (socket.destroyed) {
          return;
        }

        // Upgrade HTTP connection to WebSocket

        wss.handleUpgrade(
          request,
          socket,
          head,
          (client) => {
            handleConnection(
              client,
              matchId,
              since
            );
          }
        );

      } catch (error) {
        console.error(
          "WebSocket upgrade error:",
          error.message
        );

        socket.destroy();
      }
    }
  );

  registerSimulatorEvents();

  startHeartbeat();

  console.log("WebSocket server initialized");
}

// ========================================
// GET ACTIVE CLIENT COUNT
// ========================================

export function getConnectedClients(
  matchId = MATCH_ID
) {
  let count = 0;

  for (const client of wss.clients) {
    if (
      client.readyState === WebSocket.OPEN &&
      client.matchId === matchId
    ) {
      count++;
    }
  }

  return count;
}

// ========================================
// CLOSE WEBSOCKET SERVER
// ========================================

export function closeWebSocket() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);

    heartbeatTimer = null;
  }

  for (const client of wss.clients) {
    client.terminate();
  }

  wss.close();

  console.log("WebSocket server closed");
}