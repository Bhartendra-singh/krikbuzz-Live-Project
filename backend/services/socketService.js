import { WebSocketServer, WebSocket } from "ws";

import {
  MATCH_ID,
  getBallsSince,
  getMatchById,
} from "./matchService.js";

import {
  simulatorEvents,
} from "./simulatorService.js";

import {
  publishEvent,
  initializeRedisService,
} from "./redisService.js";

import {
  isRedisConfigured,
} from "../config/redis.js";

// ========================================
// WEBSOCKET CONFIGURATION
// ========================================

const HEARTBEAT_INTERVAL = 20000;

const REPLAY_BATCH_SIZE = 250;

const MAX_BUFFER_SIZE = 4 * 1024 * 1024;

const MAX_QUEUE_SIZE = 1000;

const RECOVERY_INTERVAL = 1000;

// ========================================
// CREATE WEBSOCKET SERVER
// ========================================

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 1024,
});

let heartbeatTimer = null;

let recoveryTimer = null;

let recoveryRunning = false;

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
// SEND EVENT TO SINGLE CLIENT
// ========================================

function sendEvent(client, event) {
  if (client.readyState !== WebSocket.OPEN) {
    return false;
  }

  // Backpressure protection

  if (client.bufferedAmount > MAX_BUFFER_SIZE) {
    client.terminate();

    return false;
  }

  try {
    client.send(JSON.stringify(event));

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
  if (
    client.isReplaying ||
    client.readyState !== WebSocket.OPEN
  ) {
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
        // Prevent duplicates

        if (ball.seq <= client.lastSeq) {
          continue;
        }

        // Verify correct ordering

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

      if (balls.length < REPLAY_BATCH_SIZE) {
        break;
      }

      // Give other connections processing time

      await new Promise((resolve) => {
        setImmediate(resolve);
      });
    }

    client.isReplaying = false;

    // Process live events received during replay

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
// ORDERED EVENT DELIVERY
// ========================================

function deliverEvent(client, event) {
  if (client.readyState !== WebSocket.OPEN) {
    return;
  }

  // Queue events while replay is running

  if (client.isReplaying) {
    queueEvent(client, event);

    return;
  }

  if (event.type === "ball") {
    // Ignore duplicate deliveries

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
// LOCAL WEBSOCKET BROADCAST
// ========================================

function broadcastLocal(event) {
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
// GLOBAL BROADCAST
// LOCAL CLIENTS + REDIS PUB/SUB
// ========================================

export function broadcastEvent(event) {
  // Broadcast immediately to local clients

  broadcastLocal(event);

  // Publish to other server instances

  if (isRedisConfigured) {
    void publishEvent(event);
  }
}

// ========================================
// HANDLE EVENTS FROM OTHER SERVERS
// ========================================

function handleRedisEvent(event) {
  // Only broadcast locally.
  // Do not publish the event back to Redis.

  broadcastLocal(event);
}

// ========================================
// HANDLE NEW CLIENT CONNECTION
// ========================================

function handleConnection(
  client,
  matchId,
  since
) {
  client.matchId = matchId;

  client.lastSeq = since;

  client.isAlive = true;

  client.isReplaying = false;

  client.pendingEvents = [];

  // ======================================
  // HEARTBEAT RESPONSE
  // ======================================

  client.on("pong", () => {
    client.isAlive = true;
  });

  // ======================================
  // CLIENT DISCONNECTION
  // ======================================

  client.on("close", () => {
    client.pendingEvents = [];

    if (process.env.NODE_ENV === "development") {
      console.log(
        `[WebSocket] Client disconnected`
      );

      console.log(
        `Active clients: ${wss.clients.size}`
      );
    }
  });

  // ======================================
  // CLIENT ERROR HANDLER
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
      `[WebSocket] Connected to ${matchId}`
    );

    console.log(
      `Last received sequence: ${since}`
    );

    console.log(
      `Active clients: ${wss.clients.size}`
    );
  }

  // Recover missed deliveries

  void replayMissedBalls(client);
}

// ========================================
// HEARTBEAT MECHANISM
// ========================================

function startHeartbeat() {
  heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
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
// AUTOMATIC MISSED BALL RECOVERY
// ========================================

function startRecoveryMonitor() {
  recoveryTimer = setInterval(async () => {
    if (
      recoveryRunning ||
      wss.clients.size === 0
    ) {
      return;
    }

    recoveryRunning = true;

    try {
      // Fetch latest committed sequence

      const match = await getMatchById(
        MATCH_ID
      );

      if (!match) {
        return;
      }

      for (const client of wss.clients) {
        if (
          client.readyState === WebSocket.OPEN &&
          client.matchId === MATCH_ID &&
          !client.isReplaying &&
          client.lastSeq < match.lastSeq
        ) {
          void replayMissedBalls(client);
        }
      }

    } catch (error) {
      console.error(
        "Recovery monitor error:",
        error.message
      );

    } finally {
      recoveryRunning = false;
    }
  }, RECOVERY_INTERVAL);

  recoveryTimer.unref();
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
  // Live ball delivery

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

  // Wicket event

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

export async function initializeWebSocket(
  server
) {
  if (initialized) {
    return;
  }

  // Initialize Redis subscription

  await initializeRedisService(
    handleRedisEvent
  );

  initialized = true;

  // Handle HTTP to WebSocket upgrade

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

        // Validate WebSocket endpoint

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

        // Reject future sequence numbers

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

        // Upgrade connection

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

  // Register event listeners

  registerSimulatorEvents();

  // Start heartbeat monitoring

  startHeartbeat();

  // Start missed delivery recovery

  startRecoveryMonitor();

  console.log(
    "WebSocket server initialized"
  );

  console.log(
    isRedisConfigured
      ? "Distributed WebSocket mode enabled"
      : "Single-server WebSocket mode enabled"
  );
}

// ========================================
// GET CONNECTED CLIENT COUNT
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
// GRACEFUL WEBSOCKET SHUTDOWN
// ========================================

export function closeWebSocket() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);

    heartbeatTimer = null;
  }

  if (recoveryTimer) {
    clearInterval(recoveryTimer);

    recoveryTimer = null;
  }

  for (const client of wss.clients) {
    client.terminate();
  }

  wss.close();

  console.log("WebSocket server closed");
}