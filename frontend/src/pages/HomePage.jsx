import { useEffect, useState } from "react";

import {
  Radio,
  WifiOff,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

// Match components

import LiveScoreboard from "@/components/match/LiveScoreboard";
import DeliveryOverlay from "@/components/match/DeliveryOverlay";
import BattingScorecard from "@/components/scorecard/BattingScorecard";
import CommentaryFeed from "@/components/commentary/CommentaryFeed";

// Prediction components

import PredictionPanel from "@/components/predictions/PredictionPanel";
import Leaderboard from "@/components/leaderboard/Leaderboard";

// AI components

import AskAI from "@/components/ai/AskAI";
import InningsHighlights from "@/components/ai/InningsHighlights";

// Chat component

import ChatPanel from "@/components/chat/ChatPanel";

// Admin component

import AdminControls from "@/components/admin/AdminControls";

// Common components

import NetworkStatus from "@/components/common/NetworkStatus";

// Custom hooks

import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";

// Services

import {
  getUserPredictions,
} from "@/services/predictionService";

// Configuration

import {
  DEFAULT_MATCH_ID,
} from "@/constants/config";

// ========================================
// USER PREDICTIONS
// ========================================

function MatchPredictions({
  match,
  user,
  onLogin,
  onPredictionSuccess,
}) {
  const [predictions, setPredictions] = useState([]);

  const [refreshKey, setRefreshKey] = useState(0);

  const matchId = match.id;

  const userId = user?.id;

  // Fetch previous predictions of logged-in user

  useEffect(() => {
    if (!userId) return;

    let active = true;

    async function loadPredictions() {
      try {
        const data = await getUserPredictions(matchId);

        if (active) {
          setPredictions(data);
        }
      } catch (error) {
        console.error(
          "Unable to load predictions:",
          error.message
        );
      }
    }

    loadPredictions();

    return () => {
      active = false;
    };
  }, [matchId, userId, refreshKey]);

  // Find prediction for the upcoming over

  const nextPrediction = match.nextPrediction;

  const userPrediction = nextPrediction
    ? predictions.find(
        (prediction) =>
          prediction.round === nextPrediction.round &&
          prediction.innings === nextPrediction.innings &&
          prediction.over === nextPrediction.over
      )
    : null;

  // Refresh predictions after successful submission

  function handlePredictionSuccess(prediction) {
    setRefreshKey((previous) => previous + 1);

    onPredictionSuccess?.(prediction);
  }

  return (
    <PredictionPanel
      match={match}
      user={user}
      onLogin={onLogin}
      userPrediction={userPrediction ?? null}
      onPredictionSuccess={handlePredictionSuccess}
    />
  );
}

// ========================================
// MATCH UNAVAILABLE
// ========================================

function MatchUnavailable({ error }) {
  return (
    <div
      role="alert"
      className="
        app-card flex flex-col items-center
        justify-center px-6 py-16 text-center
      "
    >
      <div
        className="
          mb-5 flex h-16 w-16 items-center
          justify-center rounded-2xl
          bg-red-500/10
        "
      >
        <AlertCircle
          size={32}
          className="text-red-500"
          aria-hidden="true"
        />
      </div>

      <h2 className="text-xl font-bold text-main">
        Match unavailable
      </h2>

      <p className="mt-3 max-w-sm text-sm text-secondary">
        {error || "Waiting for the match server."}
      </p>

      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn-primary mt-6"
      >
        <RefreshCw
          size={17}
          aria-hidden="true"
        />

        Try Again
      </button>
    </div>
  );
}

// ========================================
// HOME PAGE
// ========================================

function HomePage({
  onLogin,
  onPredictionSuccess,
}) {
  const { user, isAdmin } = useAuth();

  const matchId = DEFAULT_MATCH_ID;

  // Unique component keys for each user

  const userKey = user?.id || "guest";

  // Receive real-time match information

  const {
    match,
    balls,
    latestBall,
    liveMessages,
    leaderboard,
    loading,
    error,
    connectionStatus,
    isConnected,
    isStale,
    lastUpdated,
  } = useMatchSocket(matchId);

  // Check current match status

  const isLive =
    isConnected && match?.status === "LIVE";

  const isCompleted =
    match?.status === "COMPLETED";

  const hasMatch = Boolean(match);

  // ======================================
  // HANDLE PWA SHORTCUTS
  // ======================================

  useEffect(() => {
    if (!hasMatch) return;

    function scrollToSection() {
      const sectionId = window.location.hash.slice(1);

      if (!sectionId) return;

      const section = document.getElementById(sectionId);

      if (!section) return;

      const position =
        section.getBoundingClientRect().top +
        window.scrollY -
        100;

      window.scrollTo({
        top: position,
        behavior: "instant",
      });
    }

    const frame = requestAnimationFrame(
      scrollToSection
    );

    window.addEventListener(
      "hashchange",
      scrollToSection
    );

    return () => {
      cancelAnimationFrame(frame);

      window.removeEventListener(
        "hashchange",
        scrollToSection
      );
    };
  }, [hasMatch]);

  // ======================================
  // MAIN DASHBOARD
  // ======================================

  return (
    <main
      id="main-content"
      className="min-h-screen bg-app pb-28 xl:pb-12"
    >
      {/* Network connection status */}

      <NetworkStatus
        connectionStatus={connectionStatus}
        lastUpdated={lastUpdated}
      />

      {/* Live delivery animation */}

      {isConnected && (
        <DeliveryOverlay latestBall={latestBall} />
      )}

      <div className="app-container pt-6 sm:pt-8">

        {/* Page heading */}

        <div
          className="
            mb-6 flex items-center
            justify-between gap-3 sm:mb-8
          "
        >
          <div>
            <p
              className="
                mb-1 text-xs font-bold
                uppercase tracking-[0.2em]
                text-brand
              "
            >
              Match Centre
            </p>

            <h1
              className="
                text-2xl font-bold
                tracking-tight text-main
                sm:text-3xl lg:text-4xl
              "
            >
              Live Cricket
            </h1>
          </div>

          {/* Live match indicator */}

          {isLive && (
            <div
              className="
                flex items-center gap-2
                rounded-full bg-red-500/10
                px-3 py-2 text-xs font-bold
                text-red-500
              "
            >
              <Radio
                size={16}
                aria-hidden="true"
              />

              LIVE
            </div>
          )}

          {/* Offline score indicator */}

          {isStale && (
            <div
              className="
                flex items-center gap-2
                rounded-full bg-amber-500/10
                px-3 py-2 text-xs font-bold
                text-amber-500
              "
            >
              <WifiOff
                size={16}
                aria-hidden="true"
              />

              SAVED SCORE
            </div>
          )}

          {/* Completed match indicator */}

          {isCompleted && !isStale && (
            <div
              className="
                rounded-full bg-brand-soft
                px-3 py-2 text-xs font-bold
                text-brand
              "
            >
              COMPLETED
            </div>
          )}
        </div>

        {/* Match loading error */}

        {error && !match && (
          <MatchUnavailable error={error} />
        )}

        {/* Main dashboard layout */}

        {(match || loading) && (
          <div
            className="
              grid grid-cols-1
              items-start gap-5
              lg:gap-6 xl:grid-cols-12
            "
          >
            {/* ================================= */}
            {/* LEFT SECTION                      */}
            {/* ================================= */}

            <div
              className="
                min-w-0 space-y-5
                lg:space-y-6 xl:col-span-8
              "
            >
              {/* Live scoreboard */}

              <LiveScoreboard match={match} />

              {/* Admin simulation controls */}

              {isAdmin && match && (
                <AdminControls
                  match={match}
                  isConnected={isConnected}
                />
              )}

              {/* Batting scorecard */}

              {match && (
                <BattingScorecard match={match} />
              )}

              {/* AI generated innings highlights */}

              {match && (
                <InningsHighlights
                  match={match}
                  loading={loading}
                />
              )}

              {/* Ball-by-ball commentary */}

              <CommentaryFeed
                balls={balls}
                loading={loading}
                isLive={isLive}
              />
            </div>

            {/* ================================= */}
            {/* RIGHT SECTION                     */}
            {/* ================================= */}

            <aside
              aria-label="Match interactions"
              className="
                min-w-0 space-y-5
                lg:space-y-6 xl:col-span-4
              "
            >
              {/* User predictions */}

              {match && isConnected && (
                <MatchPredictions
                  key={"predictions-" + userKey}
                  match={match}
                  user={user}
                  onLogin={onLogin}
                  onPredictionSuccess={onPredictionSuccess}
                />
              )}

              {/* Predictions unavailable offline */}

              {match && !isConnected && (
                <div
                  id="predictions"
                  className="app-card p-5 sm:p-6"
                >
                  <h2 className="section-title">
                    Predict the Over
                  </h2>

                  <p className="mt-3 text-sm text-secondary">
                    Reconnect to the match server to
                    submit predictions.
                  </p>
                </div>
              )}

              {/* Live leaderboard */}

              <Leaderboard
                leaderboard={leaderboard}
                user={user}
                loading={loading}
              />

              {/* Ask AI */}

              {isConnected ? (
                <AskAI
                  key={"ask-ai-" + userKey}
                  matchId={matchId}
                  user={user}
                  onLogin={onLogin}
                />
              ) : (
                <div
                  id="ask-ai"
                  className="app-card p-5 sm:p-6"
                >
                  <h2 className="section-title">
                    Ask AI
                  </h2>

                  <p className="mt-3 text-sm text-secondary">
                    Connect to the match server to
                    ask questions.
                  </p>
                </div>
              )}

              {/* Real-time fan chat */}

              <ChatPanel
                matchId={matchId}
                user={user}
                onLogin={onLogin}
                liveMessages={liveMessages}
                isConnected={isConnected}
              />
            </aside>
          </div>
        )}

      </div>
    </main>
  );
}

export default HomePage;