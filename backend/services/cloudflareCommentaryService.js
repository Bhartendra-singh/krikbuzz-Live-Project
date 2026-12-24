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
      "dot ball",
      "no run",
      "no runs",
    ],
  ],

  [
    "1",
    [
      "Single",
      "single run",
      "one run",
      "a single",
    ],
  ],

  [
    "2",
    [
      "Double",
      "double run",
      "two runs",
    ],
  ],

  [
    "3",
    [
      "Triple",
      "three runs",
    ],
  ],

  [
    "4",
    [
      "Four",
      "four runs",
      "boundary four",
    ],
  ],

  [
    "6",
    [
      "Six",
      "six runs",
      "a maximum",
    ],
  ],

  [
    "W",
    [
      "Wicket",
      "wicket falls",
      "batter out",
      "out",
    ],
  ],

  [
    "Wd",
    [
      "Wide",
      "wide ball",
      "wide delivery",
    ],
  ],

  [
    "Nb",
    [
      "No-ball",
      "no ball",
      "no-ball called",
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

  // Support retry-after seconds and HTTP dates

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
  // Check configuration and rate limit

  if (
    !isCloudflareConfigured ||
    Date.now() < retryAt
  ) {
    return [];
  }

  // Extract verified delivery labels

  const labels = items.map(
    ({ code }) => calls.get(code)[0]
  );

  const url =
    `https://api.cloudflare.com/client/v4/` +
    `accounts/${ACCOUNT_ID}/ai/run/${MODEL}`;

  const start = Date.now();

  // Send request to Cloudflare Workers AI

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
            `Cricket: ${labels.join(",")}. ` +
            "One factual call per line, in order. " +
            "2 words each. No numbering.",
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
  // HANDLE API ERRORS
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

  const choice = result.choices?.[0];

  const neurons =
    (result.usage ?? data.usage)?.neurons;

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
    return [];
  }

  const text =
    result.response ??
    choice?.message?.content;

  if (typeof text !== "string") {
    return [];
  }

  // Separate commentary lines

  const lines = text
    .trim()
    .split(/\r?\n/);

  // Prevent incorrect delivery mapping

  if (lines.length !== items.length) {
    return [];
  }

  return lines;
}

// ========================================
// VALIDATE GENERATED COMMENTARY
// ========================================

function validateCommentary(code, line) {
  if (typeof line !== "string") {
    return null;
  }

  // Remove trailing punctuation

  const clean = line
    .trim()
    .replace(/[.!]+$/, "")
    .trim();

  // Verify commentary against delivery code

  const valid = calls.get(code)?.some(
    (phrase) =>
      phrase.toLowerCase() ===
      clean.toLowerCase()
  );

  // Reject hallucinated commentary

  return valid ? clean : null;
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
    console.warn(
      "[Cloudflare AI] Commentary error:",
      error.message
    );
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

      // Development monitoring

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

  // Check configuration, delivery and cooldown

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
    // Create queue if unavailable

    if (!queues.has(key)) {
      // Automatically process incomplete batches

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