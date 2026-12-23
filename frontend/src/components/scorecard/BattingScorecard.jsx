import { ChartNoAxesColumn, CircleDot } from "lucide-react";

// Calculate batter's strike rate
function calculateStrikeRate(runs, balls) {
  if (balls === 0) {
    return "0.00";
  }

  return ((runs / balls) * 100).toFixed(2);
}

function BattingScorecard({ match }) {
  if (!match) {
    return (
      <div className="app-card space-y-4 p-6">
        <div className="skeleton h-7 w-48" />
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-12 w-full" />
      </div>
    );
  }

  const batsmen = match.batsmen || [];

  // Check whether a player has started batting
  const hasBatted = (player) => {
    return (
      player.balls > 0 ||
      player.runs > 0 ||
      player.out ||
      player.name === match.striker ||
      player.name === match.nonStriker
    );
  };

  const battingPlayers = batsmen.filter(hasBatted);

  const yetToBat = batsmen.filter(
    (player) => !hasBatted(player)
  );

  return (
    <section className="app-card animate-fade-in overflow-hidden">

      {/* Scorecard heading */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center
            rounded-xl bg-brand-soft"
          >
            <ChartNoAxesColumn
              size={22}
              className="text-brand"
            />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Batting Scorecard
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              {match.battingTeam} • Innings {match.innings}
            </p>
          </div>
        </div>

        <span
          className="rounded-lg bg-brand-soft px-3 py-1.5
          text-sm font-bold text-brand"
        >
          {match.runs}/{match.wickets}
        </span>
      </div>

      {/* Batting statistics */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">

          <thead className="bg-surface-secondary">
            <tr className="text-xs text-muted">
              <th className="px-5 py-4 text-left font-semibold">
                BATTER
              </th>

              <th className="px-3 py-4 text-right font-semibold">
                R
              </th>

              <th className="px-3 py-4 text-right font-semibold">
                B
              </th>

              <th className="px-5 py-4 text-right font-semibold">
                SR
              </th>
            </tr>
          </thead>

          <tbody>
            {battingPlayers.map((player) => {
              const isStriker =
                player.name === match.striker &&
                !player.out &&
                !match.inningsCompleted;

              return (
                <tr
                  key={player.name}
                  className="border-b border-app transition-colors
                  hover:bg-surface-secondary"
                >
                  {/* Batter name and status */}
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          isStriker
                            ? "text-brand"
                            : "text-main"
                        }`}
                      >
                        {player.name}
                        {isStriker && " *"}
                      </span>

                      {isStriker && (
                        <CircleDot
                          size={13}
                          className="text-brand"
                        />
                      )}
                    </div>

                    <p
                      className={`mt-1 text-xs ${
                        player.out
                          ? "text-[var(--danger)]"
                          : "text-[var(--success)]"
                      }`}
                    >
                      {player.out ? "Out" : "Not out"}
                    </p>
                  </td>

                  {/* Runs */}
                  <td className="numeric px-3 py-4 text-right font-bold text-main">
                    {player.runs}
                  </td>

                  {/* Balls */}
                  <td className="numeric px-3 py-4 text-right text-secondary">
                    {player.balls}
                  </td>

                  {/* Strike rate */}
                  <td className="numeric px-5 py-4 text-right font-medium text-main">
                    {calculateStrikeRate(
                      player.runs,
                      player.balls
                    )}
                  </td>
                </tr>
              );
            })}

            {/* Extras */}
            <tr className="border-b border-app">
              <td className="px-5 py-4 font-medium text-secondary">
                Extras
              </td>

              <td
                colSpan={3}
                className="px-5 py-4 text-right font-semibold text-main"
              >
                {match.extras}
              </td>
            </tr>

            {/* Team total */}
            <tr className="bg-brand-soft">
              <td className="px-5 py-4 font-bold text-main">
                Total
              </td>

              <td
                colSpan={3}
                className="px-5 py-4 text-right"
              >
                <span className="text-base font-bold text-brand">
                  {match.runs}/{match.wickets}
                </span>

                <span className="ml-2 text-xs text-secondary">
                  ({match.overs} ov)
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Remaining players */}
      {yetToBat.length > 0 && (
        <div className="border-t border-app p-5 sm:p-6">
          <h4
            className="mb-3 text-xs font-bold uppercase
            tracking-wider text-muted"
          >
            {match.inningsCompleted
              ? "Did not bat"
              : "Yet to bat"}
          </h4>

          <div className="flex flex-wrap gap-2">
            {yetToBat.map((player) => (
              <span
                key={player.name}
                className="rounded-lg border border-app
                bg-surface-secondary px-3 py-1.5
                text-xs font-medium text-secondary"
              >
                {player.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default BattingScorecard;