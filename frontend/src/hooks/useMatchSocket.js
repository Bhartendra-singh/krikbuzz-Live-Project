import { useEffect, useState } from "react";

import {
  connectMatchSocket,
} from "@/services/socketService";

import {
  getMatchDetails,
  getMatchBalls,
} from "@/services/matchService";

import {
  getLeaderboard,
} from "@/services/predictionService";

import {
  getChatHistory,
} from "@/services/chatService";

import {
  saveScorecard,
  getSavedScorecard,
} from "@/services/offlineService";

import {
  DEFAULT_MATCH_ID,
  CONNECTION_STATUS,
} from "@/constants/config";

// ========================================
// MERGE DELIVERIES WITHOUT DUPLICATES
// ========================================

function mergeBalls(previous, incoming, comments) {
  const uniqueBalls = new Map(
    previous.map((ball) => [ball.seq, ball])
  );

  for (const ball of incoming) {
    const existing = uniqueBalls.get(ball.seq);

    let extraType =
      ball.extraType ?? existing?.extraType;

    if (!extraType) {
      if (ball.code === "Wd") {
        extraType = "WIDE";
      } else if (ball.code === "Nb") {
        extraType = "NO_BALL";
      } else {
        extraType = "NONE";
      }
    }

    uniqueBalls.set(ball.seq, {
      ...existing,
      ...ball,

      commentary:
        comments.get(ball.seq) ||
        existing?.commentary ||
        ball.commentary,

      extraType,

      legalBalls: ball.score.legal,
      isLegal: ball.legal,
      isWicket: ball.wicket,

      batsman: ball.batter,

      totalRuns: ball.score.runs,
      totalWickets: ball.score.wickets,
    });
  }

  return Array.from(uniqueBalls.values())
    .sort((a, b) => a.seq - b.seq)
    .slice(-150);
}

// ========================================
// MERGE CHAT MESSAGES
// ========================================

function mergeMessages(previous, incoming) {
  const uniqueMessages = new Map();

  for (const message of [...previous, ...incoming]) {
    uniqueMessages.set(message.id, message);
  }

  return Array.from(uniqueMessages.values())
    .sort(
      (a, b) =>
        new Date(a.createdAt) -
        new Date(b.createdAt)
    )
    .slice(-100);
}

// ========================================
// UPDATE LIVE SCOREBOARD
// ========================================

function updateScoreboard(match, ball) {
  const score = ball.score;

  const firstInnings = ball.innings === 1;

  const sameInnings =
    match.round === ball.round &&
    match.innings === ball.innings;

  return {
    ...match,

    seq: ball.seq,
    round: ball.round,
    innings: ball.innings,

    battingTeam: firstInnings
      ? match.teamA
      : match.teamB,

    bowlingTeam: firstInnings
      ? match.teamB
      : match.teamA,

    runs: score.runs,
    wickets: score.wickets,
    overs: score.overs,

    legalBalls: score.legal,
    runRate: Number(score.rate),

    extras: score.extras,
    target: score.target,
    freeHit: score.free,

    currentOver: score.recent,

    batsmen: score.bat,

    striker:
      score.bat[score.strike]?.name ?? null,

    nonStriker:
      score.bat[score.other]?.name ?? null,

    nextPrediction: ball.next,

    inningsCompleted: score.ended,

    result: score.result ?? null,

    status: score.result
      ? "COMPLETED"
      : "LIVE",

    highlights: sameInnings
      ? match.highlights
      : [],
  };
}

// ========================================
// FIND LATEST INNINGS HIGHLIGHTS
// ========================================

function findSummary(match, balls, summaries) {
  if (!match) return null;

  // Every round contains two innings

  const current = match.round * 2 + match.innings;

  // Check current and previous innings

  for (const key of [current, current - 1]) {
    const item = summaries.get(key);

    if (!item) continue;

    // Use saved completed scoreboard

    if (item.snapshot) {
      return item.snapshot;
    }

    // Find final delivery of the completed innings

    const lastBall = balls.find(
      (ball) =>
        ball.seq === item.seq &&
        ball.round === item.round &&
        ball.innings === item.innings
    );

    if (!lastBall) continue;

    return {
      round: item.round,
      innings: item.innings,

      battingTeam:
        item.innings === 1
          ? match.teamA
          : match.teamB,

      runs: lastBall.score.runs,
      wickets: lastBall.score.wickets,
      overs: lastBall.score.overs,

      highlights: item.highlights,

      inningsCompleted: true,
    };
  }

  return null;
}

// ========================================
// MAIN MATCH SOCKET HOOK
// ========================================

export const useMatchSocket = (
  matchId = DEFAULT_MATCH_ID
) => {
  // Match information

  const [match, setMatch] = useState(null);

  const [balls, setBalls] = useState([]);

  const [latestBall, setLatestBall] = useState(null);

  // Chat and leaderboard

  const [liveMessages, setLiveMessages] = useState([]);

  const [leaderboard, setLeaderboard] = useState([]);

  // Innings highlights

  const [summaries, setSummaries] = useState(
    () => new Map()
  );

  // Loading and error states

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // Offline information

  const [lastUpdated, setLastUpdated] = useState(null);

  const [syncing, setSyncing] = useState(true);

  // WebSocket connection

  const [connectionStatus, setConnectionStatus] =
    useState(CONNECTION_STATUS.CONNECTING);

  useEffect(() => {
    let active = true;

    let disconnect = null;

    let retryTimer = null;
    let recoveryTimer = null;

    let connectedBefore = false;
    let socketReady = false;

    let initializing = false;
    let recovering = false;

    let leaderboardVersion = 0;

    let currentMatch = null;
    let latestSequence = 0;

    // Store recently received commentary

    const comments = new Map();

    // Store completed innings scorecards

    const completedInnings = new Map();

    // ======================================
    // ADD OR UPDATE DELIVERIES
    // ======================================

    function addBalls(incoming) {
      // Copy commentary before updating React state

      const savedComments = new Map(comments);

      setBalls((previous) =>
        mergeBalls(
          previous,
          incoming,
          savedComments
        )
      );
    }

    // ======================================
    // STORE INNINGS SUMMARY
    // ======================================

    function storeSummary(summary) {
      const key =
        summary.round * 2 + summary.innings;

      setSummaries((previous) => {
        const updated = new Map(previous);

        updated.set(key, summary);

        // Keep only recent innings summaries

        const keys = [...updated.keys()].sort(
          (a, b) => b - a
        );

        for (const oldKey of keys.slice(4)) {
          updated.delete(oldKey);
        }

        return updated;
      });
    }

    // ======================================
    // UPDATE AND SAVE SCORECARD
    // ======================================

    function acceptScore(data) {
      if (!active || data.id !== matchId) {
        return;
      }

      // Prevent stale score updates

      if (
        currentMatch &&
        data.seq < currentMatch.seq
      ) {
        return;
      }

      currentMatch = {
        ...data,

        status: data.result
          ? "COMPLETED"
          : data.status,
      };

      setMatch(currentMatch);

      setLastUpdated(Date.now());

      setLoading(false);

      setSyncing(
        currentMatch.seq < latestSequence
      );

      setError("");

      // Save completed innings information

      if (currentMatch.inningsCompleted) {
        const key =
          currentMatch.round * 2 +
          currentMatch.innings;

        completedInnings.set(key, {
          ...currentMatch,
        });

        // Prevent unnecessary memory usage

        for (const oldKey of completedInnings.keys()) {
          if (oldKey < key - 3) {
            completedInnings.delete(oldKey);
          }
        }

        // Restore highlights received from REST API

        if (
          Array.isArray(currentMatch.highlights) &&
          currentMatch.highlights.length > 0
        ) {
          storeSummary({
            round: currentMatch.round,
            innings: currentMatch.innings,
            seq: currentMatch.seq,

            highlights: currentMatch.highlights,

            snapshot: {
              ...currentMatch,
            },
          });
        }
      }

      // Save latest score for offline access

      try {
        saveScorecard(currentMatch);
      } catch {
        console.warn(
          "Unable to save scorecard"
        );
      }
    }

    // ======================================
    // RECOVER COMPLETE SCOREBOARD
    // ======================================

    async function recoverScoreboard() {
      if (
        !active ||
        !socketReady ||
        recovering
      ) {
        return;
      }

      recovering = true;

      try {
        const data = await getMatchDetails(matchId);

        if (!active || !socketReady) {
          return;
        }

        acceptScore(data);

        const needsUpdate =
          currentMatch.seq < latestSequence;

        setSyncing(needsUpdate);

        if (needsUpdate) {
          scheduleRecovery(1000);
        }
      } catch (error) {
        if (!active || !socketReady) {
          return;
        }

        console.error(
          "Scoreboard recovery failed:",
          error.message
        );

        scheduleRecovery(5000);
      } finally {
        recovering = false;
      }
    }

    // ======================================
    // SCHEDULE SCOREBOARD RECOVERY
    // ======================================

    function scheduleRecovery(delay = 300) {
      clearTimeout(recoveryTimer);

      recoveryTimer = setTimeout(
        recoverScoreboard,
        delay
      );
    }

    // ======================================
    // FETCH LEADERBOARD
    // ======================================

    async function fetchLeaderboard() {
      const version = ++leaderboardVersion;

      try {
        const data = await getLeaderboard(matchId);

        if (
          active &&
          version === leaderboardVersion
        ) {
          setLeaderboard(data);
        }
      } catch (error) {
        console.error(
          "Unable to fetch leaderboard:",
          error.message
        );
      }
    }

    // ======================================
    // RECOVER MISSED CHAT MESSAGES
    // ======================================

    async function recoverChat() {
      try {
        const history = await getChatHistory(
          matchId
        );

        if (!active) return;

        setLiveMessages((previous) =>
          mergeMessages(previous, history)
        );
      } catch (error) {
        console.error(
          "Unable to recover chat:",
          error.message
        );
      }
    }

    // ======================================
    // FETCH RECENT BALL HISTORY
    // ======================================

    async function fetchBallHistory(sequence) {
      try {
        const since = Math.max(
          sequence - 100,
          0
        );

        const history = await getMatchBalls(
          matchId,
          since
        );

        if (!active) return;

        addBalls(history);
      } catch (error) {
        console.error(
          "Unable to fetch ball history:",
          error.message
        );
      }
    }

    // ======================================
    // HANDLE LIVE AND REPLAYED BALLS
    // ======================================

    function handleBall(ball) {
      addBalls([ball]);

      // Ignore duplicate score updates

      if (
        !currentMatch ||
        ball.seq <= currentMatch.seq
      ) {
        return;
      }

      latestSequence = Math.max(
        latestSequence,
        ball.seq
      );

      // Replay events contain limited scoreboard data

      const isReplay = !Array.isArray(
        ball.score?.bat
      );

      if (isReplay) {
        setSyncing(true);

        scheduleRecovery();

        return;
      }

      // Update live scoreboard

      const updatedMatch = updateScoreboard(
        currentMatch,
        ball
      );

      acceptScore(updatedMatch);

      setLatestBall(ball);
    }

    // ======================================
    // REAL-TIME AI COMMENTARY
    // ======================================

    function handleCommentary(event) {
      if (
        !Number.isSafeInteger(event.seq) ||
        typeof event.commentary !== "string" ||
        !event.commentary.trim()
      ) {
        return;
      }

      const commentary = event.commentary.trim();

      // Save commentary using delivery sequence

      comments.set(event.seq, commentary);

      // Keep memory usage limited

      if (comments.size > 150) {
        const oldestSequence =
          comments.keys().next().value;

        comments.delete(oldestSequence);
      }

      // Update only the matching delivery

      setBalls((previous) => {
        const index = previous.findIndex(
          (ball) => ball.seq === event.seq
        );

        // Delivery may arrive slightly later

        if (index === -1) {
          return previous;
        }

        const existing = previous[index];

        // Ignore duplicate commentary

        if (
          existing.commentary === commentary &&
          existing.aiGenerated === event.aiGenerated
        ) {
          return previous;
        }

        const updated = [...previous];

        updated[index] = {
          ...existing,

          commentary,

          aiGenerated: event.aiGenerated,
        };

        return updated;
      });
    }

    // ======================================
    // REAL-TIME INNINGS HIGHLIGHTS
    // ======================================

    function handleInningsSummary(event) {
      if (
        !Number.isSafeInteger(event.round) ||
        ![1, 2].includes(event.innings) ||
        !Array.isArray(event.highlights)
      ) {
        return;
      }

      // Remove invalid and duplicate highlights

      const highlights = [
        ...new Set(
          event.highlights
            .filter(
              (item) => typeof item === "string"
            )
            .map((item) => item.trim())
            .filter(Boolean)
        ),
      ].slice(0, 3);

      if (!highlights.length) return;

      const key =
        event.round * 2 + event.innings;

      const completedMatch =
        completedInnings.get(key);

      // Preserve the completed innings score

      storeSummary({
        round: event.round,

        innings: event.innings,

        seq: event.seq,

        highlights,

        snapshot: completedMatch
          ? {
              ...completedMatch,
              highlights,
            }
          : null,
      });

      // Update current match only when innings match

      if (
        currentMatch &&
        currentMatch.round === event.round &&
        currentMatch.innings === event.innings
      ) {
        currentMatch = {
          ...currentMatch,
          highlights,
        };

        setMatch(currentMatch);

        try {
          saveScorecard(currentMatch);
        } catch {
          console.warn(
            "Unable to save innings highlights"
          );
        }
      }
    }

    // ======================================
    // HANDLE WEBSOCKET EVENTS
    // ======================================

    function handleEvent(event) {
      if (!active) return;

      // Ignore events from another match

      if (
        event.matchId &&
        event.matchId !== matchId
      ) {
        return;
      }

      switch (event.type) {
        case "ball":
          handleBall(event);
          break;

        case "commentary":
          handleCommentary(event);
          break;

        case "inningsSummary":
          handleInningsSummary(event);
          break;

        case "chat":
          setLiveMessages((previous) =>
            mergeMessages(previous, [
              event.message,
            ])
          );
          break;

        case "leaderboard":
          leaderboardVersion++;

          setLeaderboard(event.leaderboard);
          break;

        case "overCompleted":
          // Recover any missed commentary

          fetchBallHistory(
            event.seq ?? currentMatch.seq
          );
          break;

        case "inningsCompleted":
          scheduleRecovery();
          break;

        case "matchCompleted":
          if (
            currentMatch &&
            event.seq === currentMatch.seq &&
            event.result
          ) {
            acceptScore({
              ...currentMatch,

              status: "COMPLETED",

              result: event.result,
            });
          } else {
            scheduleRecovery();
          }

          break;

        default:
          break;
      }
    }

    // ======================================
    // HANDLE CONNECTION STATUS
    // ======================================

    function handleStatus(status) {
      if (!active) return;

      socketReady =
        status === CONNECTION_STATUS.CONNECTED;

      setConnectionStatus(
        navigator.onLine
          ? status
          : CONNECTION_STATUS.OFFLINE
      );

      // Handle connection loss

      if (!socketReady) {
        setSyncing(true);

        setLatestBall(null);

        clearTimeout(recoveryTimer);

        return;
      }

      setError("");

      fetchLeaderboard();

      // Recover missed information after reconnect

      if (connectedBefore) {
        scheduleRecovery();

        recoverChat();

        if (currentMatch) {
          fetchBallHistory(currentMatch.seq);
        }
      } else {
        setSyncing(
          currentMatch.seq < latestSequence
        );
      }

      connectedBefore = true;
    }

    // ======================================
    // INITIALIZE MATCH
    // ======================================

    async function initializeMatch() {
      if (
        !active ||
        initializing ||
        disconnect
      ) {
        return;
      }

      clearTimeout(retryTimer);

      if (!navigator.onLine) {
        handleOffline();
        return;
      }

      initializing = true;

      setConnectionStatus(
        CONNECTION_STATUS.CONNECTING
      );

      try {
        const data = await getMatchDetails(
          matchId
        );

        if (!active || !navigator.onLine) {
          return;
        }

        // Validate backend response

        if (
          data.id !== matchId ||
          !Number.isSafeInteger(data.seq)
        ) {
          throw new Error(
            "Invalid match response"
          );
        }

        // Use fresh server data

        currentMatch = null;

        acceptScore(data);

        // Start WebSocket connection

        disconnect = connectMatchSocket({
          matchId,

          since: data.seq,

          onEvent: handleEvent,

          onStatus: handleStatus,
        });

        // Load recent delivery history

        fetchBallHistory(data.seq);
      } catch (error) {
        if (!active || !navigator.onLine) {
          return;
        }

        setLoading(false);

        setSyncing(true);

        setConnectionStatus(
          CONNECTION_STATUS.DISCONNECTED
        );

        setError(
          "Unable to load match. Retrying automatically..."
        );

        retryTimer = setTimeout(
          initializeMatch,
          5000
        );

        console.error(
          "Match initialization failed:",
          error.message
        );
      } finally {
        initializing = false;
      }
    }

    // ======================================
    // HANDLE INTERNET DISCONNECTION
    // ======================================

    function handleOffline() {
      clearTimeout(retryTimer);

      handleStatus(
        CONNECTION_STATUS.OFFLINE
      );

      setLoading(false);

      if (!currentMatch) {
        setError(
          "Offline. No saved score available."
        );
      } else {
        setError("");
      }
    }

    // ======================================
    // HANDLE INTERNET RECONNECTION
    // ======================================

    function handleOnline() {
      if (!active) return;

      if (!disconnect) {
        initializeMatch();
      }
    }

    // ======================================
    // RESTORE SAVED SCORECARD
    // ======================================

    function start() {
      if (!active) return;

      let saved = null;

      try {
        saved = getSavedScorecard(matchId);
      } catch {
        console.warn(
          "Unable to read saved scorecard"
        );
      }

      if (saved?.match?.id === matchId) {
        currentMatch = saved.match;
      }

      setMatch(currentMatch);

      setLastUpdated(
        currentMatch ? saved.savedAt : null
      );

      setLoading(!currentMatch);

      setError("");

      setSyncing(true);

      setBalls([]);

      setLatestBall(null);

      setLeaderboard([]);

      setLiveMessages([]);

      setSummaries(new Map());

      initializeMatch();
    }

    // ======================================
    // REGISTER NETWORK LISTENERS
    // ======================================

    window.addEventListener(
      "online",
      handleOnline
    );

    window.addEventListener(
      "offline",
      handleOffline
    );

    queueMicrotask(start);

    // ======================================
    // CLEANUP
    // ======================================

    return () => {
      active = false;

      window.removeEventListener(
        "online",
        handleOnline
      );

      window.removeEventListener(
        "offline",
        handleOffline
      );

      clearTimeout(retryTimer);

      clearTimeout(recoveryTimer);

      comments.clear();

      completedInnings.clear();

      disconnect?.();
    };
  }, [matchId]);

  // ========================================
  // CURRENT MATCH INFORMATION
  // ========================================

  const visibleMatch =
    match?.id === matchId ? match : null;

  const isConnected =
    connectionStatus ===
      CONNECTION_STATUS.CONNECTED &&
    !syncing;

  const isStale = Boolean(
    visibleMatch && !isConnected
  );

  // Current innings commentary

  const currentInningsBalls = balls.filter(
    (ball) =>
      ball.matchId === matchId &&
      ball.round === visibleMatch?.round &&
      ball.innings === visibleMatch?.innings
  );

  // Show previous innings highlights when available

  const highlightMatch =
    findSummary(
      visibleMatch,
      balls,
      summaries
    ) ?? visibleMatch;

  // Avoid displaying cached scores as live

  const displayedMatch =
    isStale && visibleMatch.status === "LIVE"
      ? {
          ...visibleMatch,

          status: "OFFLINE",

          nextPrediction: null,
        }
      : visibleMatch;

  // ========================================
  // RETURN INFORMATION TO REACT COMPONENTS
  // ========================================

  return {
    match: displayedMatch,

    highlightMatch,

    balls: currentInningsBalls,

    latestBall: isConnected
      ? latestBall
      : null,

    liveMessages,
    leaderboard,

    loading,
    error,

    connectionStatus,

    isConnected,
    isStale,
    lastUpdated,
  };
};