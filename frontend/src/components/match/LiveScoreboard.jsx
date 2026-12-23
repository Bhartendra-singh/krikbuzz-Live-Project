import { Zap, Target, Trophy } from "lucide-react";

import { useTheme } from "@/hooks/useTheme";

import "flag-icons/css/flag-icons.min.css";

// Country flag codes
const teamFlags = {
  India: "in",
  Australia: "au",
};

// Choose ball colour based on delivery
function getBallStyle(ball) {
  switch (String(ball)) {
    case "4":
      return "ball-four";

    case "6":
      return "ball-six";

    case "W":
      return "ball-wicket";

    case "Wd":
    case "Nb":
      return "ball-extra";

    default:
      return "";
  }
}

function LiveScoreboard({ match }) {
  const { isDark } = useTheme();

  if (!match) {
    return (
      <div className="app-card space-y-5 p-8">
        <div className="skeleton h-7 w-32" />
        <div className="skeleton h-10 w-52" />
        <div className="skeleton h-24 w-60" />
        <div className="skeleton h-6 w-40" />
      </div>
    );
  }

  const currentOver = match.currentOver || [];

  // Calculate remaining balls
  const totalBalls = match.totalOvers * 6;

  const remainingBalls = Math.max(
    totalBalls - match.legalBalls,
    0
  );

  // Calculate required runs during chase
  const requiredRuns = match.target
    ? Math.max(match.target - match.runs, 0)
    : 0;

  // Calculate required run rate
  const requiredRunRate =
    match.target && remainingBalls > 0
      ? ((requiredRuns * 6) / remainingBalls).toFixed(2)
      : null;

  // Count only legal deliveries
  const legalBallsInOver = currentOver.filter(
    (ball) => !["Wd", "Nb"].includes(String(ball))
  ).length;

  const emptyBalls = Math.max(6 - legalBallsInOver, 0);

  return (
    <section
      id="live-match"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Scoreboard banner */}
      <div className="relative isolate overflow-hidden bg-[#071122]">

        {/* Stadium background */}
        <img
          src="/images/cricket-hero.png"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full
          object-cover object-[68%_center] sm:object-center"
        />

        {/* Dark overlay for readability */}
        <div
          className="absolute inset-0 -z-10"
          style={{
            background: `
              linear-gradient(
                90deg,
                rgba(4,10,22,0.96) 0%,
                rgba(4,10,22,0.80) 35%,
                rgba(4,10,22,0.20) 75%,
                rgba(4,10,22,0.08) 100%
              )
            `,
          }}
        />

        <div className="p-5 text-white sm:p-7 lg:p-9">

          {/* Match status */}
          <div className="mb-7 flex flex-wrap items-center gap-3">

            {match.status === "LIVE" && (
              <div
                className="flex items-center gap-2 rounded-full
                border border-red-400/30 bg-red-500/15
                px-3 py-1.5"
              >
                <span className="live-dot" />

                <span
                  className="text-xs font-bold tracking-wider
                  text-red-300"
                >
                  LIVE
                </span>
              </div>
            )}

            {match.status === "COMPLETED" && (
              <span className="rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-bold">
                COMPLETED
              </span>
            )}

            <span className="text-xs font-semibold text-white/80">
              {match.innings === 1
                ? "1st Innings"
                : "2nd Innings"}
            </span>

            <span className="h-1 w-1 rounded-full bg-white/50" />

            <span className="text-xs font-semibold text-white/80">
              {match.totalOvers} Overs
            </span>

          </div>

          {/* Teams */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">

            <div className="flex items-center gap-2">
              <span
                className={`fi fi-${teamFlags[match.teamA]}
                rounded-sm text-xl sm:text-2xl`}
              />

              <h2 className="text-lg font-bold sm:text-2xl lg:text-3xl">
                {match.teamA}
              </h2>
            </div>

            <span className="text-xs font-bold text-white/60">
              VS
            </span>

            <div className="flex items-center gap-2">
              <span
                className={`fi fi-${teamFlags[match.teamB]}
                rounded-sm text-xl sm:text-2xl`}
              />

              <h2 className="text-lg font-bold sm:text-2xl lg:text-3xl">
                {match.teamB}
              </h2>
            </div>

          </div>

          {/* Batting team */}
          <p className="mt-5 text-sm font-medium text-slate-300">
            {match.battingTeam} batting
          </p>

          {/* Live score */}
          <div className="mt-1 flex flex-wrap items-end gap-3">

            <h3
              key={`${match.runs}-${match.wickets}`}
              className="score-display animate-score-pop"
            >
              {match.runs}

              <span className="text-[#c6ff00]">/</span>

              {match.wickets}
            </h3>

            <span className="mb-2 text-lg font-medium text-slate-200">
              ({match.overs} ov)
            </span>

          </div>

          {/* Match statistics */}
          <div
            className="mt-5 flex flex-wrap items-center
            gap-x-6 gap-y-3 text-sm"
          >
            <div className="flex items-center gap-2">
              <span className="text-slate-300">CRR</span>

              <strong className="numeric">
                {Number(match.runRate).toFixed(2)}
              </strong>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-300">Extras</span>

              <strong>{match.extras}</strong>
            </div>

            {match.target && (
              <div className="flex items-center gap-2">
                <span className="text-slate-300">Target</span>

                <strong>{match.target}</strong>
              </div>
            )}

            {requiredRunRate !== null &&
              match.status === "LIVE" &&
              requiredRuns > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-300">RRR</span>

                  <strong className="text-[#c6ff00]">
                    {requiredRunRate}
                  </strong>
                </div>
              )}
          </div>

          {/* Free hit indicator */}
          {match.freeHit && (
            <div
              className="mt-5 inline-flex animate-slide-up
              items-center gap-2 rounded-lg bg-yellow-400
              px-3 py-2 text-xs font-bold text-black"
            >
              <Zap size={16} fill="currentColor" />

              FREE HIT
            </div>
          )}

          {/* Required runs during second innings */}
          {match.target &&
            match.status === "LIVE" &&
            requiredRuns > 0 &&
            remainingBalls > 0 && (
              <div
                className="mt-5 flex w-fit items-center gap-2
                rounded-xl border border-white/15
                bg-black/40 px-4 py-3 backdrop-blur-sm"
              >
                <Target
                  size={18}
                  className="shrink-0 text-[#c6ff00]"
                />

                <p className="text-sm font-semibold">
                  {match.battingTeam} need{" "}
                  <span className="text-[#c6ff00]">
                    {requiredRuns} runs
                  </span>{" "}
                  from {remainingBalls} balls
                </p>
              </div>
            )}

        </div>
      </div>

      {/* Current over */}
      <div
        className={`border-t border-app px-5 py-5
        sm:px-7 lg:px-9 ${
          isDark ? "bg-[#101827]" : "bg-white"
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">

          <h4 className="text-sm font-semibold text-secondary">
            This Over
          </h4>

          <div className="flex flex-wrap items-center gap-2">

            {currentOver.map((ball, index) => (
              <span
                key={index}
                className={`ball-badge animate-score-pop
                ${getBallStyle(ball)}`}
              >
                {ball}
              </span>
            ))}

            {Array.from({ length: emptyBalls }).map((_, index) => (
              <span
                key={`empty-${index}`}
                className="ball-badge ball-empty"
                aria-hidden="true"
              />
            ))}

          </div>
        </div>
      </div>

      {/* Match result */}
      {match.result && (
        <div
          className="flex items-center gap-3 border-t
          border-app bg-brand-soft px-6 py-4"
        >
          <Trophy
            size={22}
            className="shrink-0 text-yellow-500"
          />

          <p className="text-sm font-bold text-brand">
            {match.result}
          </p>
        </div>
      )}
    </section>
  );
}

export default LiveScoreboard;