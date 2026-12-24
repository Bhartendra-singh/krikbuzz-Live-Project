import "dotenv/config";

import {
  test,
  before,
  after,
} from "node:test";

import assert from "node:assert/strict";

import { randomUUID } from "node:crypto";

// ========================================
// TEST ENVIRONMENT CONFIGURATION
// ========================================

// Disable external services for API tests

process.env.NODE_ENV = "test";
process.env.AI_API_KEY = "";
process.env.REDIS_URL = "";
process.env.AI_AUTO_COMMENTARY = "false";

// Import application after test configuration

const { default: app } = await import(
  "../app.js"
);

const { default: prisma } = await import(
  "../config/db.js"
);

// ========================================
// TEST CONFIGURATION
// ========================================

let server;

let BASE_URL;

let authToken;

let testUserId;

const testUser = {
  name: "Krikbuzz Test User",

  email: `test-${randomUUID()}@example.com`,

  password: `Test-${randomUUID()}`,
};

// ========================================
// COMMON HTTP REQUEST HELPER
// ========================================

async function request(
  endpoint,
  {
    method = "GET",
    body,
    token,
  } = {}
) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${BASE_URL}${endpoint}`,
    {
      method,

      headers,

      body:
        body !== undefined
          ? JSON.stringify(body)
          : undefined,

      signal: AbortSignal.timeout(20000),
    }
  );

  const data = await response.json();

  return {
    status: response.status,
    data,
    headers: response.headers,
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

  if (!match) {
    throw new Error(
      "Demo match missing. Initialize the backend first."
    );
  }

  // Start isolated HTTP server on a random port

  await new Promise((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", resolve);

    server.once("error", reject);
  });

  const port = server.address().port;

  BASE_URL = `http://127.0.0.1:${port}`;

  console.log("API test server started");

  // Create temporary authenticated test user

  const signup = await request(
    "/api/auth/signup",
    {
      method: "POST",
      body: testUser,
    }
  );

  assert.equal(signup.status, 201);

  assert.ok(signup.data.token);

  authToken = signup.data.token;

  const user = await prisma.user.findUnique({
    where: {
      email: testUser.email,
    },
  });

  assert.ok(user);

  testUserId = user.id;
});

// ========================================
// TEST 1 - HEALTH CHECK
// ========================================

test("GET /api/health should return status ok", async () => {
  const response = await request(
    "/api/health"
  );

  assert.equal(response.status, 200);

  assert.deepEqual(response.data, {
    status: "ok",
  });
});

// ========================================
// TEST 2 - ROOT ENDPOINT
// ========================================

test("GET / should return API information", async () => {
  const response = await request("/");

  assert.equal(response.status, 200);

  assert.ok(response.data.message);
});

// ========================================
// TEST 3 - SIGNUP TOKEN
// ========================================

test("Signup should return a JWT token", () => {
  assert.equal(typeof authToken, "string");

  assert.equal(
    authToken.split(".").length,
    3
  );
});

// ========================================
// TEST 4 - PASSWORD HASHING
// ========================================

test("Password should be stored as a hash", async () => {
  const user = await prisma.user.findUnique({
    where: {
      id: testUserId,
    },
  });

  assert.ok(user);

  assert.notEqual(
    user.passwordHash,
    testUser.password
  );

  assert.match(
    user.passwordHash,
    /^\$argon2id\$/
  );
});

// ========================================
// TEST 5 - DEFAULT FAN ROLE
// ========================================

test("New user should receive FAN role", async () => {
  const user = await prisma.user.findUnique({
    where: {
      id: testUserId,
    },
  });

  assert.equal(user.role, "FAN");
});

// ========================================
// TEST 6 - DUPLICATE SIGNUP
// ========================================

test("Duplicate signup should return 409", async () => {
  const response = await request(
    "/api/auth/signup",
    {
      method: "POST",
      body: testUser,
    }
  );

  assert.equal(response.status, 409);
});

// ========================================
// TEST 7 - INVALID EMAIL
// ========================================

test("Invalid signup email should return 400", async () => {
  const response = await request(
    "/api/auth/signup",
    {
      method: "POST",

      body: {
        name: "Invalid User",
        email: "invalid-email",
        password: testUser.password,
      },
    }
  );

  assert.equal(response.status, 400);
});

// ========================================
// TEST 8 - SUCCESSFUL LOGIN
// ========================================

test("Valid login should return JWT", async () => {
  const response = await request(
    "/api/auth/login",
    {
      method: "POST",

      body: {
        email: testUser.email,
        password: testUser.password,
      },
    }
  );

  assert.equal(response.status, 200);

  assert.ok(response.data.token);
});

// ========================================
// TEST 9 - WRONG PASSWORD
// ========================================

test("Wrong password should return 401", async () => {
  const response = await request(
    "/api/auth/login",
    {
      method: "POST",

      body: {
        email: testUser.email,
        password: "WrongPassword123",
      },
    }
  );

  assert.equal(response.status, 401);
});

// ========================================
// TEST 10 - MISSING JWT
// ========================================

test("Missing JWT should return 401", async () => {
  const response = await request(
    "/api/auth/me"
  );

  assert.equal(response.status, 401);
});

// ========================================
// TEST 11 - INVALID JWT
// ========================================

test("Invalid JWT should return 401", async () => {
  const response = await request(
    "/api/auth/me",
    {
      token: "invalid.token.value",
    }
  );

  assert.equal(response.status, 401);
});

// ========================================
// TEST 12 - VALID JWT
// ========================================

test("Valid JWT should return user profile", async () => {
  const response = await request(
    "/api/auth/me",
    {
      token: authToken,
    }
  );

  assert.equal(response.status, 200);

  assert.equal(
    response.data.user.id,
    testUserId
  );

  assert.equal(
    response.data.user.role,
    "FAN"
  );

  assert.equal(
    response.data.user.passwordHash,
    undefined
  );
});

// ========================================
// TEST 13 - GET MATCHES
// ========================================

test("GET matches should return demo match", async () => {
  const response = await request(
    "/api/matches"
  );

  assert.equal(response.status, 200);

  assert.ok(
    Array.isArray(response.data.matches)
  );

  const demo = response.data.matches.find(
    (match) => match.id === "demo"
  );

  assert.ok(demo);

  assert.equal(demo.status, "LIVE");
});

// ========================================
// TEST 14 - MATCH DETAILS
// ========================================

test("Match details should contain scoreboard", async () => {
  const response = await request(
    "/api/matches/demo"
  );

  assert.equal(response.status, 200);

  const match = response.data.match;

  assert.equal(match.id, "demo");

  assert.equal(typeof match.runs, "number");

  assert.equal(typeof match.wickets, "number");

  assert.equal(typeof match.overs, "string");

  assert.equal(typeof match.runRate, "number");

  assert.ok(Number.isInteger(match.seq));
});

// ========================================
// TEST 15 - INVALID MATCH
// ========================================

test("Unknown match should return 404", async () => {
  const response = await request(
    "/api/matches/invalid-match"
  );

  assert.equal(response.status, 404);
});

// ========================================
// TEST 16 - BALL HISTORY AND REPLAY
// ========================================

test("Ball history should return ordered missed balls", async () => {
  const match = await request(
    "/api/matches/demo"
  );

  const latestSeq = match.data.match.seq;

  assert.ok(latestSeq > 0);

  const since = Math.max(
    0,
    latestSeq - 5
  );

  const response = await request(
    `/api/matches/demo/balls?since=${since}`
  );

  assert.equal(response.status, 200);

  const { balls } = response.data;

  assert.ok(Array.isArray(balls));

  assert.ok(
    balls.length >= latestSeq - since
  );

  for (let i = 0; i < balls.length; i++) {
    assert.equal(
      balls[i].seq,
      since + i + 1
    );

    assert.equal(balls[i].type, "ball");
  }
});

// ========================================
// TEST 17 - INVALID SEQUENCE
// ========================================

test("Negative sequence should return 400", async () => {
  const response = await request(
    "/api/matches/demo/balls?since=-5"
  );

  assert.equal(response.status, 400);
});

// ========================================
// TEST 18 - ADMIN AUTHORIZATION
// ========================================

test("FAN cannot manually simulate a delivery", async () => {
  const response = await request(
    "/api/matches/demo/simulate",
    {
      method: "POST",
      token: authToken,
    }
  );

  assert.equal(response.status, 403);
});

// ========================================
// TEST 19 - UNAUTHENTICATED SIMULATION
// ========================================

test("Simulation without JWT should return 401", async () => {
  const response = await request(
    "/api/matches/demo/simulate",
    {
      method: "POST",
    }
  );

  assert.equal(response.status, 401);
});

// ========================================
// TEST 20 - PREDICTION WINDOW
// ========================================

test("Prediction window should return available buckets", async () => {
  const response = await request(
    "/api/matches/demo/prediction-window"
  );

  assert.equal(response.status, 200);

  const window = response.data.predictionWindow;

  assert.ok(Number.isInteger(window.over));

  assert.deepEqual(
    window.availableBuckets,
    ["0-5", "6-10", "11+"]
  );
});

// ========================================
// TEST 21 - INVALID PREDICTION BUCKET
// ========================================

test("Invalid prediction bucket should return 400", async () => {
  const response = await request(
    "/api/matches/demo/predictions",
    {
      method: "POST",

      token: authToken,

      body: {
        innings: 1,
        over: 2,
        bucket: "INVALID",
      },
    }
  );

  assert.equal(response.status, 400);
});

// ========================================
// TEST 22 - DUPLICATE PREDICTION
// ========================================

test("Duplicate prediction should return 409", async () => {
  // Fetch the current prediction window

  const windowResponse = await request(
    "/api/matches/demo/prediction-window"
  );

  assert.equal(
    windowResponse.status,
    200,
    "Prediction window should be available"
  );

  const window =
    windowResponse.data.predictionWindow;

  assert.ok(
    window,
    "Prediction window must exist"
  );

  // Prepare prediction payload

  const prediction = {
    round: window.round,
    innings: window.innings,
    over: window.over,
    bucket: "6-10",
  };

  // Match the exact prediction window

  const predictionWhere = {
    userId: testUserId,
    matchId: "demo",
    round: window.round,
    inningsNo: window.innings,
    overNumber: window.over,
  };

  // Ensure the test user has no prediction
  // for this particular over

  const initialCount =
    await prisma.prediction.count({
      where: predictionWhere,
    });

  assert.equal(
    initialCount,
    0,
    "Test user already has a prediction for this over"
  );

  // ========================================
  // FIRST PREDICTION
  // ========================================

  const first = await request(
    "/api/matches/demo/predictions",
    {
      method: "POST",
      token: authToken,
      body: prediction,
    }
  );

  assert.equal(
    first.status,
    201,
    `First prediction failed. Response: ${
      JSON.stringify(first.data)
    }`
  );

  // ========================================
  // DUPLICATE PREDICTION
  // ========================================

  const second = await request(
    "/api/matches/demo/predictions",
    {
      method: "POST",
      token: authToken,
      body: prediction,
    }
  );

  assert.equal(
    second.status,
    409,
    `Expected duplicate prediction rejection. Response: ${
      JSON.stringify(second.data)
    }`
  );

  // Verify that rejection is specifically
  // caused by a duplicate prediction

  assert.ok(
    JSON.stringify(second.data).includes(
      "You have already predicted this over"
    ),
    `Unexpected conflict reason: ${
      JSON.stringify(second.data)
    }`
  );

  // ========================================
  // VERIFY DATABASE CONSISTENCY
  // ========================================

  const finalCount =
    await prisma.prediction.count({
      where: predictionWhere,
    });

  assert.equal(
    finalCount,
    1,
    "Exactly one prediction should exist in the database"
  );
});

// ========================================
// TEST 23 - LEADERBOARD
// ========================================

test("Leaderboard should return an array", async () => {
  const response = await request(
    "/api/matches/demo/leaderboard"
  );

  assert.equal(response.status, 200);

  assert.ok(
    Array.isArray(response.data.leaderboard)
  );
});

// ========================================
// TEST 24 - CHAT AUTHENTICATION
// ========================================

test("Chat without JWT should return 401", async () => {
  const response = await request(
    "/api/matches/demo/chat",
    {
      method: "POST",

      body: {
        text: "Nice shot!",
      },
    }
  );

  assert.equal(response.status, 401);
});

// ========================================
// TEST 25 - ABUSIVE CHAT MODERATION
// ========================================

test("Abusive chat should return 422", async () => {
  const response = await request(
    "/api/matches/demo/chat",
    {
      method: "POST",

      token: authToken,

      body: {
        text: "You are an idiot",
      },
    }
  );

  assert.equal(response.status, 422);
});

// ========================================
// TEST 26 - CHAT HISTORY
// ========================================

test("Chat history should return messages", async () => {
  const response = await request(
    "/api/matches/demo/chat?limit=10"
  );

  assert.equal(response.status, 200);

  assert.ok(
    Array.isArray(response.data.messages)
  );

  assert.ok(
    response.data.messages.length <= 10
  );
});

// ========================================
// TEST 27 - ASK THE MATCH
// ========================================

test("Ask API should return grounded answer", async () => {
  const response = await request(
    "/api/matches/demo/ask",
    {
      method: "POST",

      token: authToken,

      body: {
        question: "Who is the top scorer?",
      },
    }
  );

  assert.equal(response.status, 200);

  assert.equal(
    typeof response.data.answer,
    "string"
  );

  assert.ok(response.data.answer.length > 0);
});

// ========================================
// TEST 28 - AI HALLUCINATION PREVENTION
// ========================================

test("Unsupported future prediction should be refused", async () => {
  const response = await request(
    "/api/matches/demo/ask",
    {
      method: "POST",

      token: authToken,

      body: {
        question: "Who will win tomorrow?",
      },
    }
  );

  assert.equal(response.status, 200);

  assert.match(
    response.data.answer,
    /cannot answer/i
  );
});

// ========================================
// TEST 29 - UNKNOWN ROUTE
// ========================================

test("Unknown API route should return 404", async () => {
  const response = await request(
    "/api/unknown-route"
  );

  assert.equal(response.status, 404);
});

// ========================================
// TEST 30 - CHAT RATE LIMITING
// ========================================

test("Chat should enforce five attempts per ten seconds", async () => {
  // Use a separate temporary user so previous
  // moderation attempts do not affect this test.

  const email =
    `rate-${randomUUID()}@example.com`;

  try {
    const signup = await request(
      "/api/auth/signup",
      {
        method: "POST",

        body: {
          name: "Rate Limit Test",
          email,
          password: testUser.password,
        },
      }
    );

    assert.equal(signup.status, 201);

    const token = signup.data.token;

    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(
          "/api/matches/demo/chat",
          {
            method: "POST",
            token,

            body: {
              text: "You are an idiot",
            },
          }
        )
      )
    );

    const blocked = responses.filter(
      (response) => response.status === 422
    );

    const limited = responses.filter(
      (response) => response.status === 429
    );

    assert.equal(blocked.length, 5);

    assert.equal(limited.length, 1);

    assert.ok(
      limited[0].headers.get("retry-after")
    );

  } finally {
    await prisma.user.deleteMany({
      where: {
        email,
        role: "FAN",
      },
    });
  }
});

// ========================================
// AFTER ALL TESTS - CLEANUP
// ========================================

after(async () => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        email: testUser.email,
      },
    });

    if (user) {
      await prisma.$transaction([
        prisma.prediction.deleteMany({
          where: {
            userId: user.id,
          },
        }),

        prisma.chatMessage.deleteMany({
          where: {
            userId: user.id,
          },
        }),

        prisma.user.delete({
          where: {
            id: user.id,
          },
        }),
      ]);
    }

    console.log("Temporary test data removed");

  } finally {
    if (server?.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
      });
    }

    await prisma.$disconnect();

    console.log("API test server closed");
  }
});