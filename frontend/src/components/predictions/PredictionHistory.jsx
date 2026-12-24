import { useEffect, useState } from "react";

import {
  Target,
  Trophy,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { getUserPredictions } from "@/services/predictionService";
import { getApiErrorMessage } from "@/services/api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Get prediction result and display colour
function getPredictionResult(prediction) {
  if (!prediction.isSettled) {
    return {
      label: "Pending",
      color: "text-muted",
      background: "bg-surface-secondary",
      icon: Clock,
    };
  }

  if (prediction.points === 10) {
    return {
      label: "Correct",
      color: "text-[var(--success)]",
      background: "bg-emerald-500/10",
      icon: CheckCircle2,
    };
  }

  if (prediction.points === 3) {
    return {
      label: "Adjacent",
      color: "text-[var(--warning)]",
      background: "bg-yellow-500/10",
      icon: Target,
    };
  }

  return {
    label: "Incorrect",
    color: "text-[var(--danger)]",
    background: "bg-red-500/10",
    icon: XCircle,
  };
}

function PredictionHistory({
  matchId = DEFAULT_MATCH_ID,
  refreshKey = 0,
}) {
  const [predictions, setPredictions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  // Fetch user's prediction history
  useEffect(() => {
    let active = true;

    const fetchPredictions = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getUserPredictions(matchId);

        if (active) {
          setPredictions(data);
        }
      } catch (error) {
        if (active) {
          setError(getApiErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchPredictions();

    return () => {
      active = false;
    };
  }, [matchId, refreshKey]);

  // Calculate prediction statistics
  const settledPredictions = predictions.filter(
    (prediction) => prediction.isSettled
  );

  const correctPredictions = settledPredictions.filter(
    (prediction) => prediction.points === 10
  );

  const totalPoints = settledPredictions.reduce(
    (total, prediction) => total + prediction.points,
    0
  );

  const accuracy = settledPredictions.length
    ? Math.round(
        (correctPredictions.length /
          settledPredictions.length) *
          100
      )
    : 0;

  // Show latest five predictions initially
  const visiblePredictions = showAll
    ? predictions
    : predictions.slice(0, 5);

  return (
    <section
      id="prediction-history"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Header */}
      <div
        className="flex items-center gap-3
        border-b border-app p-5 sm:p-6"
      >
        <div
          className="flex h-11 w-11 items-center
          justify-center rounded-xl bg-brand-soft"
        >
          <Target size={23} className="text-brand" />
        </div>

        <div>
          <h3 className="text-lg font-bold text-main">
            My Predictions
          </h3>

          <p className="mt-0.5 text-xs text-muted">
            Your latest 50 predictions
          </p>
        </div>
      </div>

      {/* Loading state */}
      {loading && predictions.length === 0 && (
        <div className="space-y-4 p-5">
          <div className="skeleton h-24 w-full" />

          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="skeleton h-20 w-full"
            />
          ))}
        </div>
      )}

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="m-5 rounded-xl border border-red-500/20
          bg-red-500/10 p-4 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && predictions.length === 0 && (
        <div
          className="flex flex-col items-center
          px-6 py-12 text-center"
        >
          <div
            className="mb-4 flex h-16 w-16 items-center
            justify-center rounded-full bg-brand-soft"
          >
            <Target size={32} className="text-brand" />
          </div>

          <h4 className="font-semibold text-main">
            No predictions yet
          </h4>

          <p className="mt-2 text-sm text-muted">
            Predict the next over to start earning points.
          </p>
        </div>
      )}

      {predictions.length > 0 && (
        <>
          {/* Performance summary */}
          <div className="grid grid-cols-3 gap-3 p-5">

            {/* Total points */}
            <div
              className="flex flex-col items-center rounded-xl
              bg-brand-soft px-2 py-4 text-center"
            >
              <Trophy size={21} className="text-brand" />

              <span className="mt-2 text-2xl font-extrabold text-brand">
                {totalPoints}
              </span>

              <span className="mt-1 text-xs text-secondary">
                Points
              </span>
            </div>

            {/* Correct predictions */}
            <div
              className="flex flex-col items-center rounded-xl
              bg-emerald-500/10 px-2 py-4 text-center"
            >
              <CheckCircle2
                size={21}
                className="text-[var(--success)]"
              />

              <span
                className="mt-2 text-2xl font-extrabold
                text-[var(--success)]"
              >
                {correctPredictions.length}
              </span>

              <span className="mt-1 text-xs text-secondary">
                Correct
              </span>
            </div>

            {/* Prediction accuracy */}
            <div
              className="flex flex-col items-center rounded-xl
              bg-blue-500/10 px-2 py-4 text-center"
            >
              <TrendingUp
                size={21}
                className="text-[var(--info)]"
              />

              <span
                className="mt-2 text-2xl font-extrabold
                text-[var(--info)]"
              >
                {settledPredictions.length
                  ? `${accuracy}%`
                  : "—"}
              </span>

              <span className="mt-1 text-xs text-secondary">
                Accuracy
              </span>
            </div>
          </div>

          {/* Prediction history */}
          <div className="space-y-3 px-5 pb-5">

            {visiblePredictions.map((prediction) => {
              const result = getPredictionResult(prediction);

              const Icon = result.icon;

              return (
                <article
                  key={prediction.id}
                  className="rounded-xl border border-app
                  bg-surface-secondary p-4"
                >
                  {/* Over information */}
                  <div
                    className="flex flex-wrap items-center
                    justify-between gap-2"
                  >
                    <div>
                      <h4 className="text-sm font-bold text-main">
                        Over {prediction.over}
                      </h4>

                      <p className="mt-1 text-xs text-muted">
                        Round {prediction.round} • Innings{" "}
                        {prediction.innings}
                      </p>
                    </div>

                    {/* Prediction status */}
                    <div
                      className={`flex items-center gap-1.5
                        rounded-lg px-2.5 py-1.5 text-xs
                        font-semibold ${result.background}
                        ${result.color}`}
                    >
                      <Icon size={14} />

                      {result.label}
                    </div>
                  </div>

                  {/* Prediction details */}
                  <div
                    className="mt-4 grid grid-cols-3 gap-2
                    border-t border-app pt-4"
                  >
                    <div>
                      <p className="text-xs text-muted">
                        Predicted
                      </p>

                      <p className="mt-1 text-sm font-bold text-main">
                        {prediction.bucket}
                      </p>
                    </div>

                    <div className="text-center">
                      <p className="text-xs text-muted">
                        Actual
                      </p>

                      <p className="mt-1 text-sm font-bold text-main">
                        {prediction.actualRuns ?? "—"}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-muted">
                        Points
                      </p>

                      <p
                        className={`mt-1 text-sm font-bold
                        ${result.color}`}
                      >
                        {prediction.isSettled
                          ? `+${prediction.points}`
                          : "—"}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}

          </div>

          {/* Show more predictions */}
          {predictions.length > 5 && (
            <div className="border-t border-app p-4">
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className="btn-secondary w-full"
              >
                {showAll ? (
                  <>
                    <ChevronUp size={18} />
                    Show Less
                  </>
                ) : (
                  <>
                    <ChevronDown size={18} />
                    View All Predictions
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default PredictionHistory;