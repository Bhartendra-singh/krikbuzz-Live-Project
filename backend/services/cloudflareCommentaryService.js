import "dotenv/config";

// ========================================
// CLOUDFLARE AI CONFIGURATION
// ========================================

const ACCOUNT_ID =
  process.env.CLOUDFLARE_ACCOUNT_ID;

const API_TOKEN =
  process.env.CLOUDFLARE_API_TOKEN;

const MODEL =
  process.env.CLOUDFLARE_AI_MODEL;

const BATCH_SIZE = 3;

const BATCH_TIMEOUT = 6500;

const REQUEST_TIMEOUT = 15000;

export const isCloudflareConfigured = Boolean(
  ACCOUNT_ID &&
  API_TOKEN &&
  MODEL
);

// ========================================
// VERIFIED COMMENTARY OPTIONS
// ========================================

const calls = new Map([
  [
    "0",
    [
      "Dot",
      "Dot ball",
      "No run",
      "No runs",
    ],
  ],

  [
    "1",
    [
      "Single",
      "Single run",
      "One run",
      "A single",
    ],
  ],

  [
    "2",
    [
      "Double",
      "Two runs",
      "Double run",
    ],
  ],

  [
    "3",
    [
      "Triple",
      "Three runs",
    ],
  ],

  [
    "4",
    [
      "Four",
      "Four runs",
      "Boundary four",
      "A four",
    ],
  ],

  [
    "6",
    [
      "Six",
      "Six runs",
      "A maximum",
      "Maximum",
    ],
  ],

  [
    "W",
    [
      "Wicket",
      "Wicket falls",
      "Batter out",
      "Out",
      "A wicket",
    ],
  ],

  [
    "Wd",
    [
      "Wide",
      "Wide ball",
      "Wide delivery",
      "Wide called",
    ],
  ],

  [
    "Nb",
    [
      "No-ball",
      "No ball",
      "No-ball called",
      "No ball called",
    ],
  ],
]);

// ========================================
// COMMENTARY QUEUE
// ========================================

const queues = new Map();

let retryAt = 0;

// ========================================
// RATE LIMIT MANAGEMENT
// ========================================

function handleRateLimit(response) {
  const raw = (
    response.headers.get("retry-after") ?? ""
  ).trim();

  const now = Date.now();

  // Support seconds and HTTP dates

  const delay = /^\d+(?:\.\d+)?$/.test(raw)
    ? Math.ceil(Number(raw) * 1000)
    : Date.parse(raw) - now;

  // Default cooldown of 60 seconds

  const wait =
    Number.isFinite(delay) && delay > 0
      ? delay
      : 60000;

  retryAt = Math.max(
    retryAt,
    now + wait
  );

  console.warn(
    `[Cloudflare AI] Paused for ` +
    `${Math.ceil((retryAt - now) / 1000)}s`
  );
}

// ========================================
// GENERATE BATCH COMMENTARY
// ========================================

async function fetchCalls(items) {
  // Check configuration and cooldown

  if (
    !isCloudflareConfigured ||
    Date.now() < retryAt ||
    !items.length
  ) {
    return [];
  }

  // ======================================
  // BUILD VERIFIED COMMENTARY OPTIONS
  // ======================================

  // Send two factual options per delivery.
  // Only server-controlled phrases are used.

  const options = items
    .map(({ code }) =>
      calls.get(code)
        .slice(0, 2)
        .join("|")
    )
    .join("\n");

  // ======================================
  // CLOUDFLARE API ENDPOINT
  // ======================================

  const url =
    `https://api.cloudflare.com/client/v4/` +
    `accounts/${ACCOUNT_ID}/ai/run/${MODEL}`;

  const start = Date.now();

  // ======================================
  // SEND AI REQUEST
  // ======================================

  const response = await fetch(url, {
    method: "POST",

    headers: {
      Authorization: `Bearer ${API_TOKEN}`,

      "Content-Type": "application/json",
    },

    signal: AbortSignal.timeout(
      REQUEST_TIMEOUT
    ),

    body: JSON.stringify({
      messages: [
        {
          role: "user",

          content:
            "Cricket commentary. " +
            "Choose one exact phrase per row. " +
            "Options are separated by |. " +
            "Keep original row order. " +
            "One chosen phrase per line. " +
            "No numbering or extra text.\n" +
            options,
        },
      ],

      // Disable unnecessary reasoning

      chat_template_kwargs: {
        enable_thinking: false,
      },

      // Limit output token consumption

      max_completion_tokens: 40,

      temperature: 0.1,

      stream: false,
    }),
  });

  // ======================================
  // HANDLE RATE LIMIT
  // ======================================

  if (response.status === 429) {
    handleRateLimit(response);
  }

  // ======================================
  // HANDLE HTTP ERRORS
  // ======================================

  if (!response.ok) {
    await response.body
      ?.cancel()
      .catch(() => {});

    throw new Error(
      `Cloudflare HTTP ${response.status}`
    );
  }

  // ======================================
  // EXTRACT AI RESPONSE
  // ======================================

  const data = await response.json();

  const result = data.result ?? data;

  const choice =
    result.choices?.[0] ??
    data.choices?.[0];

  const usage =
    result.usage ?? data.usage;

  const neurons = usage?.neurons;

  // ======================================
  // DEVELOPMENT MONITORING
  // ======================================

  if (process.env.NODE_ENV === "development") {
    console.log(
      `[Cloudflare AI] ` +
      `Balls: ${items.length} | ` +
      `Time: ${Date.now() - start}ms | ` +
      `Neurons: ${
        Number.isFinite(neurons)
          ? neurons.toFixed(4)
          : "N/A"
      }`
    );
  }

  // ======================================
  // REJECT INCOMPLETE AI RESPONSES
  // ======================================

  if (
    data.success === false ||
    (
      choice &&
      choice.finish_reason !== "stop"
    )
  ) {
    if (
      process.env.NODE_ENV === "development"
    ) {
      console.warn(
        "[Cloudflare AI] Incomplete response:",
        choice?.finish_reason ?? "Unknown"
      );
    }

    return [];
  }

  // ======================================
  // EXTRACT COMMENTARY TEXT
  // ======================================

  const text =
    result.response ||
    choice?.message?.content ||
    "";

  if (
    typeof text !== "string" ||
    !text.trim()
  ) {
    return [];
  }

  // ======================================
  // NORMALIZE RESPONSE LINES
  // ======================================

  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Prevent incorrect delivery mapping

  if (lines.length !== items.length) {
    if (
      process.env.NODE_ENV === "development"
    ) {
      console.warn(
        `[Cloudflare AI] Invalid batch format | ` +
        `Expected: ${items.length} | ` +
        `Received: ${lines.length}`
      );
    }

    return [];
  }

  return lines;
}

// ========================================
// VALIDATE GENERATED COMMENTARY
// ========================================

function validateCommentary(code, line) {
  if (
    typeof line !== "string" ||
    !calls.has(code)
  ) {
    return null;
  }

  // Normalize harmless formatting differences

  const clean = line
    .trim()
    .replace(/^[-*]\s+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/[.!]+$/, "")
    .trim()
    .replace(/\s+/g, " ");

  // Match against verified phrases only

  const verified = calls.get(code).find(
    (phrase) =>
      phrase.toLowerCase() ===
      clean.toLowerCase()
  );

  // Return canonical server-controlled text

  return verified ?? null;
}

// ========================================
// PROCESS COMMENTARY BATCH
// ========================================

async function flush(key) {
  const group = queues.get(key);

  if (!group) {
    return;
  }

  // Remove current batch before API request

  queues.delete(key);

  // Clear incomplete batch timer

  clearTimeout(group.timer);

  let lines = [];

  try {
    lines = await fetchCalls(group.items);

  } catch (error) {
    if (
      error.name === "TimeoutError" ||
      error.name === "AbortError"
    ) {
      console.warn(
        "[Cloudflare AI] Request timed out"
      );
    } else {
      console.warn(
        "[Cloudflare AI] Commentary error:",
        error.message
      );
    }
  }

  // ======================================
  // RESOLVE DELIVERIES INDEPENDENTLY
  // ======================================

  group.items.forEach(
    ({ code, seq, resolve }, index) => {
      const line = validateCommentary(
        code,
        lines[index]
      );

      // Return verified commentary or null

      resolve(line);

      // ==================================
      // DEVELOPMENT MONITORING
      // ==================================

      if (
        process.env.NODE_ENV === "development"
      ) {
        console.log(
          `[Commentary] Seq ${seq} | ` +
          `Code ${code} | ` +
          `${
            line
              ? "AI VERIFIED"
              : "LOCAL FALLBACK"
          }`
        );

        // Display rejected AI phrases
        // without exposing credentials

        if (!line && lines[index]) {
          console.warn(
            `[Commentary] Rejected phrase | ` +
            `Code ${code} | ` +
            `${JSON.stringify(
              lines[index].slice(0, 100)
            )}`
          );
        }
      }
    }
  );
}

// ========================================
// ADD DELIVERY TO COMMENTARY QUEUE
// ========================================

export function queueCall(ball) {
  // Normalize numeric and string codes

  const code = String(ball?.code ?? "");

  // Check configuration and cooldown

  if (
    !isCloudflareConfigured ||
    !calls.has(code) ||
    Date.now() < retryAt
  ) {
    return Promise.resolve(null);
  }

  // ======================================
  // UNIQUE QUEUE PER MATCH AND INNINGS
  // ======================================

  const key = JSON.stringify([
    ball.matchId,
    ball.round,
    ball.innings,
  ]);

  return new Promise((resolve) => {
    if (!queues.has(key)) {
      // Process incomplete batches automatically

      const timer = setTimeout(() => {
        void flush(key);
      }, BATCH_TIMEOUT);

      queues.set(key, {
        items: [],
        timer,
      });
    }

    const group = queues.get(key);

    // Store only required delivery information

    group.items.push({
      code,

      seq: ball.seq,

      resolve,
    });

    // ====================================
    // PROCESS FULL OR FINAL BATCH
    // ====================================

    if (
      group.items.length >= BATCH_SIZE ||
      ball.score?.ended
    ) {
      void flush(key);
    }
  });
}