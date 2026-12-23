import { useState } from "react";

import {
  Target,
  Lock,
  CheckCircle2,
  Trophy,
  Loader2,
  LogIn,
  Zap,
} from "lucide-react";

import toast from "react-hot-toast";

import { submitPrediction } from "@/services/predictionService";
import { getApiErrorMessage } from "@/services/api";
import { PREDICTION_BUCKETS } from "@/constants/config";

function PredictionPanel({
  match,
  user,
  onLogin,
  userPrediction = null,
  onPredictionSuccess,
}) {
  const [selection, setSelection] = useState(null);
  const [submitted, setSubmitted] = useState(null);
  const [loading, setLoading] = useState(false);

  const predictionWindow = match?.nextPrediction;

  // Identify the current prediction window
  const windowKey = [
    match?.id,
    user?.id,
    predictionWindow?.round,
    predictionWindow?.innings,
    predictionWindow?.over,
  ].join("-");

  const selectedBucket =
    selection?.key === windowKey ? selection.bucket : "";

  const submittedBucket =
    submitted?.key === windowKey
      ? submitted.bucket
      : userPrediction?.bucket;

  const isSubmitted = Boolean(submittedBucket);

  const isLocked =
    !predictionWindow ||
    match?.status !== "LIVE" ||
    isSubmitted;

  // Select a prediction option
  const handleSelect = (bucket) => {
    if (isLocked || loading) return;

    setSelection({
      key: windowKey,
      bucket,
    });
  };

  // Submit prediction to backend
  const handleSubmit = async () => {
    if (!user) {
      onLogin?.();
      return;
    }

    if (isLocked || loading) return;

    if (!selectedBucket) {
      toast.error("Please select a prediction.");
      return;
    }

    try {
      setLoading(true);

      const prediction = {
        innings: predictionWindow.innings,
        over: predictionWindow.over,
        round: predictionWindow.round,
        bucket: selectedBucket,
      };

      const result = await submitPrediction(
        prediction,
        match.id
      );

      setSubmitted({
        key: windowKey,
        bucket: selectedBucket,
      });

      toast.success("Prediction submitted successfully!");

      onPredictionSuccess?.(result.prediction);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      id="predictions"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-5 sm:p-6">
        <div className="flex items-center gap-3">

          <div
            className="flex h-11 w-11 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <Target size={24} className="text-brand" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Predict the Over
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Back your cricket knowledge
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1 rounded-lg
          bg-yellow-500/10 px-2.5 py-1.5"
        >
          <Zap
            size={15}
            className="text-yellow-500"
            fill="currentColor"
          />

          <span className="text-xs font-bold text-[var(--warning)]">
            +10 PTS
          </span>
        </div>
      </div>

      <div className="px-5 pb-6 sm:px-6">

        {/* Loading state */}
        {!match && (
          <div className="space-y-4">
            <div className="skeleton h-12 w-full" />
            <div className="skeleton h-20 w-full" />
            <div className="skeleton h-12 w-full" />
          </div>
        )}

        {/* Prediction window available */}
        {match && predictionWindow && match.status === "LIVE" && (
          <>
            <div
              className="mb-5 flex items-center justify-between
              rounded-xl border border-app bg-surface-secondary
              px-4 py-3"
            >
              <span className="text-sm font-medium text-secondary">
                Innings {predictionWindow.innings}
              </span>

              <span className="text-sm font-bold text-brand">
                Over {predictionWindow.over}
              </span>
            </div>

            <p className="mb-4 text-sm font-medium text-secondary">
              How many runs will be scored in this over?
            </p>

            {/* Prediction options */}
            <div className="grid grid-cols-3 gap-3">
              {PREDICTION_BUCKETS.map((bucket) => {
                const isSelected = isSubmitted
                  ? submittedBucket === bucket
                  : selectedBucket === bucket;

                return (
                  <button
                    key={bucket}
                    type="button"
                    onClick={() => handleSelect(bucket)}
                    disabled={isLocked || loading}
                    aria-pressed={isSelected}
                    className={`relative flex flex-col items-center
                      justify-center rounded-xl border-2 py-5
                      transition-all duration-200
                      ${
                        isSelected
                          ? "border-[var(--primary)] bg-brand-soft text-brand"
                          : "border-app bg-surface-secondary text-main hover:border-[var(--primary)]"
                      }
                      ${
                        isSubmitted && isSelected
                          ? "disabled:opacity-100"
                          : ""
                      }`}
                  >
                    {isSelected && (
                      <CheckCircle2
                        size={15}
                        className="absolute right-2 top-2 text-brand"
                      />
                    )}

                    <span className="text-xl font-extrabold sm:text-2xl">
                      {bucket}
                    </span>

                    <span className="mt-1 text-xs font-medium">
                      Runs
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Prediction submitted */}
            {isSubmitted ? (
              <div
                className="mt-5 flex items-center gap-3
                rounded-xl border border-emerald-500/20
                bg-emerald-500/10 p-4"
              >
                <CheckCircle2
                  size={23}
                  className="shrink-0 text-[var(--success)]"
                />

                <div>
                  <p className="text-sm font-semibold text-main">
                    Prediction Locked
                  </p>

                  <p className="mt-1 text-xs text-secondary">
                    You predicted {submittedBucket} runs.
                    Waiting for the result.
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading || (user && !selectedBucket)}
                className="btn-primary mt-5 w-full"
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Submitting...
                  </>
                ) : user ? (
                  <>
                    <Target size={18} />
                    Submit Prediction
                  </>
                ) : (
                  <>
                    <LogIn size={18} />
                    Sign In to Predict
                  </>
                )}
              </button>
            )}

            <p className="mt-3 text-center text-xs text-muted">
              Predictions close on the first delivery of the over.
            </p>
          </>
        )}

        {/* Prediction window closed */}
        {match &&
          (!predictionWindow || match.status !== "LIVE") && (
            <div
              className="flex flex-col items-center rounded-xl
              bg-surface-secondary px-5 py-8 text-center"
            >
              <Lock
                size={30}
                className="mb-3 text-muted"
              />

              <h4 className="font-semibold text-main">
                Predictions Closed
              </h4>

              <p className="mt-2 text-sm text-muted">
                Waiting for the next prediction window.
              </p>
            </div>
          )}

        {/* Points information */}
        <div className="mt-6 border-t border-app pt-5">

          <div className="mb-4 flex items-center gap-2">
            <Trophy size={17} className="text-yellow-500" />

            <h4 className="text-sm font-semibold text-main">
              Points System
            </h4>
          </div>

          <div className="space-y-3 text-sm">

            <div className="flex items-center justify-between">
              <span className="text-secondary">
                Correct prediction
              </span>

              <span className="font-bold text-[var(--success)]">
                +10 pts
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-secondary">
                Adjacent bucket
              </span>

              <span className="font-bold text-[var(--warning)]">
                +3 pts
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-secondary">
                Incorrect prediction
              </span>

              <span className="font-bold text-muted">
                0 pts
              </span>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}

export default PredictionPanel;