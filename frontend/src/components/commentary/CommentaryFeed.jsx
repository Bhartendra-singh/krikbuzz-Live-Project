import {
  MessagesSquare,
  Radio,
  Sparkles,
  ChevronDown,
} from "lucide-react";

import { useState } from "react";

// Get delivery label and colour
function getDeliveryInfo(ball) {
  if (ball.isWicket ?? ball.wicket) {
    return {
      label: "W",
      style: "ball-wicket",
      description: "Wicket!",
    };
  }

  if (ball.extraType === "WIDE") {
    return {
      label: "Wd",
      style: "ball-extra",
      description: "Wide ball",
    };
  }

  if (ball.extraType === "NO_BALL") {
    return {
      label: "Nb",
      style: "ball-extra",
      description: "No ball",
    };
  }

  if (ball.extraType === "BYE") {
    return {
      label: "B",
      style: "ball-extra",
      description: `${ball.extraRuns} bye runs`,
    };
  }

  if (ball.extraType === "LEG_BYE") {
    return {
      label: "Lb",
      style: "ball-extra",
      description: `${ball.extraRuns} leg bye runs`,
    };
  }

  if (ball.runs === 6) {
    return {
      label: "6",
      style: "ball-six",
      description: "SIX!",
    };
  }

  if (ball.runs === 4) {
    return {
      label: "4",
      style: "ball-four",
      description: "FOUR!",
    };
  }

  return {
    label: ball.runs ?? 0,
    style: "",
    description:
      ball.runs === 0
        ? "No run"
        : `${ball.runs} ${ball.runs === 1 ? "run" : "runs"}`,
  };
}

// Format delivery number from legal balls
function getDeliveryNumber(ball) {
  if (!Number.isInteger(ball.legalBalls)) {
    return `#${ball.seq}`;
  }

  const isExtra =
    ball.extraType === "WIDE" ||
    ball.extraType === "NO_BALL" ||
    ball.isLegal === false;

  const delivery = isExtra
    ? ball.legalBalls + 1
    : ball.legalBalls;

  if (delivery < 1) {
    return `#${ball.seq}`;
  }

  const over = Math.floor((delivery - 1) / 6);
  const ballNumber = ((delivery - 1) % 6) + 1;

  return `${over}.${ballNumber}`;
}

function CommentaryFeed({
  balls = [],
  loading = false,
  isLive = false,
}) {
  const [visibleCount, setVisibleCount] = useState(10);

  // Show latest deliveries first
  const sortedBalls = [...balls].sort(
    (a, b) => b.seq - a.seq
  );

  const visibleBalls = sortedBalls.slice(0, visibleCount);

  // Show more previous deliveries
  const loadMore = () => {
    setVisibleCount((previous) => previous + 10);
  };

  return (
    <section
      id="commentary"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Commentary header */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <MessagesSquare
              size={22}
              className="text-brand"
            />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Commentary
            </h3>

            <div className="mt-1 flex items-center gap-1.5">
              <Sparkles size={13} className="text-brand" />

              <span className="text-xs text-muted">
                Ball-by-ball updates
              </span>
            </div>
          </div>
        </div>

        {isLive && (
          <div
            className="flex items-center gap-2 rounded-full
            bg-red-500/10 px-3 py-1.5"
          >
            <span className="live-dot" />

            <span className="text-xs font-bold text-[var(--danger)]">
              LIVE
            </span>
          </div>
        )}
      </div>

      {/* Loading state */}
      {loading && balls.length === 0 && (
        <div className="space-y-6 p-5 sm:p-6">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex items-center gap-4"
            >
              <div className="skeleton h-10 w-10 shrink-0 rounded-full" />

              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-40" />
                <div className="skeleton h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && balls.length === 0 && (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <div
            className="mb-4 flex h-16 w-16 items-center
            justify-center rounded-full bg-brand-soft"
          >
            <Radio size={30} className="text-brand" />
          </div>

          <h4 className="text-base font-semibold text-main">
            Waiting for deliveries
          </h4>

          <p className="mt-2 text-sm text-muted">
            Live commentary will appear here.
          </p>
        </div>
      )}

      {/* Commentary timeline */}
      <div>
        {visibleBalls.map((ball, index) => {
          const delivery = getDeliveryInfo(ball);

          const batter = ball.batsman || ball.batter;
          const bowler = ball.bowler;

          const isLatest = index === 0;

          const runs = ball.totalRuns ?? ball.score?.runs;

          const wickets =
            ball.totalWickets ?? ball.score?.wickets;

          return (
            <article
              key={ball.seq}
              className={`border-b border-app px-5 py-5
                transition-colors duration-200 sm:px-6
                ${
                  isLatest
                    ? "bg-brand-soft"
                    : "hover:bg-surface-secondary"
                }`}
            >
              <div className="flex items-start gap-3 sm:gap-5">

                {/* Delivery number */}
                <div className="flex w-11 shrink-0 flex-col items-center gap-2">
                  <span className="numeric text-sm font-bold text-main">
                    {getDeliveryNumber(ball)}
                  </span>

                  <span
                    className={`ball-badge ${delivery.style}`}
                  >
                    {delivery.label}
                  </span>
                </div>

                {/* Delivery details */}
                <div className="min-w-0 flex-1">

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-main">
                      {bowler && batter
                        ? `${bowler} to ${batter}`
                        : delivery.description}
                    </h4>

                    {isLatest && (
                      <span
                        className="rounded-md bg-brand-soft
                        px-2 py-1 text-[10px] font-bold
                        tracking-wider text-brand"
                      >
                        LATEST
                      </span>
                    )}
                  </div>

                  {/* Commentary text */}
                  <p
                    className="mt-2 break-anywhere text-sm
                    leading-6 text-secondary"
                  >
                    {ball.commentary?.trim() ||
                      delivery.description}
                  </p>

                  {/* Score after delivery */}
                  {runs != null && wickets != null && (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-xs text-muted">
                        Score
                      </span>

                      <span
                        className="numeric rounded-md
                        bg-surface-secondary px-2 py-1
                        text-xs font-bold text-main"
                      >
                        {runs}/{wickets}
                      </span>
                    </div>
                  )}

                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Load more button */}
      {visibleCount < sortedBalls.length && (
        <div className="flex justify-center p-4">
          <button
            onClick={loadMore}
            className="btn-secondary w-full"
          >
            <ChevronDown size={18} />

            Show Previous Deliveries
          </button>
        </div>
      )}
    </section>
  );
}

export default CommentaryFeed;