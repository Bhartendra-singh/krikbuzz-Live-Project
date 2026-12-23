import { useState } from "react";

import {
  Trophy,
  Medal,
  Crown,
  ChevronDown,
  ChevronUp,
  Users,
} from "lucide-react";

// Get initials from user's name
function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

// Get medal colour based on rank
function getRankColor(rank) {
  if (rank === 1) return "text-yellow-500";
  if (rank === 2) return "text-slate-400";
  if (rank === 3) return "text-orange-500";

  return "text-muted";
}

function Leaderboard({
  leaderboard = [],
  user,
  loading = false,
}) {
  const [showAll, setShowAll] = useState(false);

  // Show top five players initially
  const visiblePlayers = showAll
    ? leaderboard
    : leaderboard.slice(0, 5);

  // Find logged-in user's ranking
  const currentPlayer = leaderboard.find(
    (player) => player.userId === user?.id
  );

  return (
    <section
      id="leaderboard"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">

          <div
            className="flex h-11 w-11 items-center
            justify-center rounded-xl bg-yellow-500/10"
          >
            <Trophy size={23} className="text-yellow-500" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Leaderboard
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Top prediction scores
            </p>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 rounded-lg
          bg-surface-secondary px-3 py-2"
        >
          <Users size={15} className="text-muted" />

          <span className="text-xs font-semibold text-secondary">
            {leaderboard.length}
          </span>
        </div>
      </div>

      {/* Loading state */}
      {loading && leaderboard.length === 0 && (
        <div className="space-y-5 p-5">
          {[1, 2, 3, 4, 5].map((item) => (
            <div
              key={item}
              className="flex items-center gap-3"
            >
              <div className="skeleton h-10 w-10 shrink-0 rounded-full" />

              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-3 w-20" />
              </div>

              <div className="skeleton h-6 w-12" />
            </div>
          ))}
        </div>
      )}

      {/* Empty leaderboard */}
      {!loading && leaderboard.length === 0 && (
        <div className="flex flex-col items-center px-6 py-10 text-center">

          <div
            className="mb-4 flex h-16 w-16 items-center
            justify-center rounded-full bg-yellow-500/10"
          >
            <Trophy size={30} className="text-yellow-500" />
          </div>

          <h4 className="font-semibold text-main">
            No rankings yet
          </h4>

          <p className="mt-2 text-sm text-muted">
            Make a prediction to compete for the top spot.
          </p>
        </div>
      )}

      {/* Logged-in user's rank */}
      {currentPlayer && (
        <div
          className="mx-5 mt-5 flex items-center
          justify-between rounded-xl border
          border-[var(--primary)] bg-brand-soft p-4"
        >
          <div>
            <p className="text-xs font-medium text-secondary">
              Your Rank
            </p>

            <p className="mt-1 text-2xl font-extrabold text-brand">
              #{currentPlayer.rank}
            </p>
          </div>

          <div className="text-right">
            <p className="text-xs font-medium text-secondary">
              Your Points
            </p>

            <p className="mt-1 text-2xl font-extrabold text-brand">
              {currentPlayer.points}
            </p>
          </div>
        </div>
      )}

      {/* Player rankings */}
      {leaderboard.length > 0 && (
        <div className="px-5 py-4">

          <div
            className="mb-2 flex justify-between
            text-xs font-semibold uppercase
            tracking-wider text-muted"
          >
            <span>Rank & Player</span>
            <span>Points</span>
          </div>

          {visiblePlayers.map((player) => {
            const isCurrentUser = player.userId === user?.id;

            return (
              <div
                key={player.userId}
                className={`flex items-center justify-between
                  gap-3 border-b border-app py-4
                  last:border-0`}
              >
                <div className="flex min-w-0 items-center gap-3">

                  {/* Rank and medal */}
                  <div className="flex w-6 shrink-0 justify-center">

                    {player.rank === 1 ? (
                      <Crown
                        size={23}
                        className="text-yellow-500"
                        fill="currentColor"
                      />
                    ) : player.rank <= 3 ? (
                      <Medal
                        size={22}
                        className={getRankColor(player.rank)}
                      />
                    ) : (
                      <span className="text-sm font-bold text-muted">
                        {player.rank}
                      </span>
                    )}

                    {player.rank <= 3 && (
                      <span className="sr-only">
                        Rank {player.rank}
                      </span>
                    )}
                  </div>

                  {/* User avatar */}
                  <div
                    className={`flex h-10 w-10 shrink-0
                      items-center justify-center rounded-full
                      text-sm font-bold ${
                        isCurrentUser
                          ? "bg-[var(--primary)] text-[var(--primary-text)]"
                          : "bg-surface-secondary text-secondary"
                      }`}
                  >
                    {getInitials(player.name)}
                  </div>

                  {/* Player details */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">

                      <p
                        className={`truncate text-sm font-semibold ${
                          isCurrentUser
                            ? "text-brand"
                            : "text-main"
                        }`}
                      >
                        {player.name}
                      </p>

                      {isCurrentUser && (
                        <span
                          className="rounded bg-brand-soft
                          px-1.5 py-0.5 text-[10px]
                          font-bold text-brand"
                        >
                          YOU
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-muted">
                      {player.correctPredictions} /{" "}
                      {player.totalPredictions} correct
                    </p>
                  </div>
                </div>

                {/* Total points */}
                <div className="shrink-0 text-right">
                  <p className="numeric text-lg font-bold text-main">
                    {player.points}
                  </p>

                  <span className="text-xs text-muted">
                    pts
                  </span>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Show more rankings */}
      {leaderboard.length > 5 && (
        <div className="border-t border-app p-4">
          <button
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
                View Full Leaderboard
              </>
            )}
          </button>
        </div>
      )}

      {/* Footer */}
      <div
        className="border-t border-app
        bg-surface-secondary px-5 py-3"
      >
        <p className="text-center text-xs text-muted">
          Rankings update after every completed over.
        </p>
      </div>
    </section>
  );
}

export default Leaderboard;