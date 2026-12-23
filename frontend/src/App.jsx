import { useEffect, useState } from "react";

import {
  Bell,
  Sun,
  Moon,
  Trophy,
  MessageCircle,
  Sparkles,
  Target,
  Activity,
} from "lucide-react";

import { getMatchDetails } from "./services/matchService";

function App() {
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [darkMode, setDarkMode] = useState(
    document.documentElement.classList.contains("dark")
  );

  // Change website theme
  const toggleTheme = () => {
    const newTheme = darkMode ? "light" : "dark";

    document.documentElement.classList.remove("dark", "light");
    document.documentElement.classList.add(newTheme);

    document.documentElement.style.colorScheme = newTheme;

    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        newTheme === "dark" ? "#070b14" : "#f4f7f6"
      );

    localStorage.setItem("krikbuzz-theme", newTheme);

    setDarkMode(!darkMode);
  };

  // Fetch live match details
  useEffect(() => {
    let active = true;
    let timer;

    const fetchMatch = async () => {
      try {
        const data = await getMatchDetails();

        if (active) {
          setMatch(data);
          setError("");
        }
      } catch {
        if (active) {
          setError("Unable to connect to the match server.");
        }
      } finally {
        if (active) {
          setLoading(false);

          timer = setTimeout(fetchMatch, 3000);
        }
      }
    };

    fetchMatch();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="min-h-screen bg-app text-main">

      {/* Navbar */}
      <header className="sticky top-0 z-50 glass-panel border-b border-app">
        <div className="app-container flex h-18 items-center justify-between">

          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
              <Activity
                size={26}
                className="text-brand"
                strokeWidth={3}
              />
            </div>

            <h1 className="text-xl font-black italic tracking-tight sm:text-2xl">
              Krikbuzz
              <span className="text-brand"> Live</span>
            </h1>
          </div>

          {/* Navigation */}
          <nav className="hidden items-center gap-8 text-sm font-medium lg:flex">
            <span className="text-brand">Live Match</span>
            <span className="text-muted">Predictions</span>
            <span className="text-muted">Leaderboard</span>
            <span className="text-muted">Ask AI</span>
          </nav>

          {/* Header actions */}
          <div className="flex items-center gap-2">
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={21} /> : <Moon size={21} />}
            </button>

            <button
              className="icon-button"
              aria-label="Notifications"
              disabled
            >
              <Bell size={21} />
            </button>

            <button
              className="btn-primary hidden sm:inline-flex"
              disabled
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="app-container py-6 lg:py-10">

        <div className="mb-7 flex items-center justify-between">
          <div>
            <p className="mb-1 text-xs font-bold tracking-[0.2em] text-brand">
              MATCH CENTRE
            </p>

            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">
              Live Cricket
            </h2>
          </div>

          {match?.status === "LIVE" && !error && (
            <div className="flex items-center gap-2">
              <span className="live-dot"></span>

              <span className="text-xs font-bold text-red-500">
                LIVE
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
            {error} Retrying automatically...
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

          {/* Left section */}
          <div className="space-y-6 lg:col-span-2">

            {/* Scoreboard */}
            <section className="app-card relative overflow-hidden p-6 md:p-9">

              <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-soft blur-3xl"></div>

              <div className="relative">

                <div className="mb-7 flex items-center justify-between">
                  <span className="rounded-lg bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand">
                    {match
                      ? `Innings ${match.innings}`
                      : "Match Centre"}
                  </span>

                  <span className="text-sm text-muted">
                    {match?.totalOvers ?? 5} Overs
                  </span>
                </div>

                {loading ? (
                  <div className="space-y-5">
                    <div className="skeleton h-8 w-52"></div>
                    <div className="skeleton h-24 w-60"></div>
                    <div className="skeleton h-6 w-40"></div>
                  </div>
                ) : match ? (
                  <>
                    <h2 className="mb-4 text-xl font-bold sm:text-3xl">
                      {match.teamA}

                      <span className="mx-3 text-sm font-medium text-muted">
                        VS
                      </span>

                      {match.teamB}
                    </h2>

                    <p className="mb-2 text-sm text-secondary">
                      {match.battingTeam} batting
                    </p>

                    <div className="flex flex-wrap items-end gap-4">
                      <h3
                        key={match.runs}
                        className="score-display animate-score-pop"
                      >
                        {match.runs}
                        <span className="text-brand">/</span>
                        {match.wickets}
                      </h3>

                      <span className="mb-2 text-lg text-secondary">
                        ({match.overs} ov)
                      </span>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-6 text-sm">

                      <div>
                        <span className="text-muted">CRR </span>
                        <strong>
                          {Number(match.runRate).toFixed(2)}
                        </strong>
                      </div>

                      <div>
                        <span className="text-muted">Extras </span>
                        <strong>{match.extras}</strong>
                      </div>

                      {match.target && (
                        <div>
                          <span className="text-muted">Target </span>
                          <strong>{match.target}</strong>
                        </div>
                      )}
                    </div>

                    {/* Current over */}
                    <div className="mt-8 border-t border-app pt-6">

                      <p className="mb-4 text-sm font-semibold text-secondary">
                        This Over
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {match.currentOver?.map((ball, index) => {
                          let ballClass = "";

                          if (String(ball) === "6") {
                            ballClass = "ball-six";
                          } else if (String(ball) === "4") {
                            ballClass = "ball-four";
                          } else if (String(ball) === "W") {
                            ballClass = "ball-wicket";
                          } else if (["Wd", "Nb"].includes(ball)) {
                            ballClass = "ball-extra";
                          }

                          return (
                            <span
                              key={index}
                              className={`ball-badge ${ballClass}`}
                            >
                              {ball}
                            </span>
                          );
                        })}

                        {!match.currentOver?.length && (
                          <span className="text-sm text-muted">
                            Waiting for the next delivery...
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center">
                    <Activity
                      size={42}
                      className="mx-auto mb-4 text-brand"
                    />

                    <h3 className="text-xl font-bold">
                      Match unavailable
                    </h3>

                    <p className="mt-2 text-sm text-muted">
                      Waiting for the backend server.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Batting scorecard */}
            <section className="app-card p-6">
              <h3 className="section-title mb-5">
                Batting Scorecard
              </h3>

              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-app text-muted">
                    <th className="pb-3 font-medium">Batter</th>
                    <th className="pb-3 text-right font-medium">R</th>
                    <th className="pb-3 text-right font-medium">B</th>
                    <th className="pb-3 text-right font-medium">SR</th>
                  </tr>
                </thead>

                <tbody>
                  {match?.batsmen
                    ?.filter(
                      (player) =>
                        player.balls > 0 ||
                        player.name === match.striker ||
                        player.name === match.nonStriker
                    )
                    .map((player) => (
                      <tr
                        key={player.name}
                        className="border-b border-app last:border-0"
                      >
                        <td className="py-4 font-medium">

                          {player.name}

                          {player.name === match.striker && (
                            <span className="ml-1 text-brand">*</span>
                          )}

                          {player.out && (
                            <span className="ml-2 text-xs text-red-400">
                              OUT
                            </span>
                          )}
                        </td>

                        <td className="py-4 text-right font-bold">
                          {player.runs}
                        </td>

                        <td className="py-4 text-right text-secondary">
                          {player.balls}
                        </td>

                        <td className="py-4 text-right text-secondary">
                          {player.balls > 0
                            ? (
                                (player.runs / player.balls) *
                                100
                              ).toFixed(1)
                            : "0.0"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Right section */}
          <aside className="space-y-6">

            {/* Predictions */}
            <section className="app-card p-6">
              <div className="mb-4 flex items-center gap-3">
                <Target className="text-brand" size={24} />

                <h3 className="text-lg font-bold">
                  Predict the Over
                </h3>
              </div>

              <p className="mb-5 text-sm text-muted">
                How many runs will be scored in the upcoming over?
              </p>

              <div className="grid grid-cols-3 gap-2">
                {["0-5", "6-10", "11+"].map((bucket) => (
                  <button
                    key={bucket}
                    className="rounded-xl border border-app bg-surface-secondary py-4 font-bold"
                    disabled
                  >
                    {bucket}
                  </button>
                ))}
              </div>

              <p className="mt-4 text-xs text-brand">
                Earn up to 10 points per prediction
              </p>
            </section>

            {/* Leaderboard */}
            <section className="app-card p-6">
              <div className="flex items-center gap-3">
                <Trophy size={23} className="text-yellow-500" />

                <h3 className="text-lg font-bold">
                  Leaderboard
                </h3>
              </div>

              <p className="mt-4 text-sm text-muted">
                Live fan rankings will appear here.
              </p>
            </section>

            {/* Ask AI */}
            <section className="app-card p-6">
              <div className="flex items-center gap-3">
                <Sparkles size={23} className="text-brand" />

                <h3 className="text-lg font-bold">
                  Ask AI
                </h3>
              </div>

              <p className="mt-3 text-sm text-muted">
                Get instant answers about the live match.
              </p>

              <button
                className="btn-primary mt-5 w-full"
                disabled
              >
                <Sparkles size={18} />
                Ask a Question
              </button>
            </section>

            {/* Fan chat */}
            <section className="app-card p-6">
              <div className="flex items-center gap-3">
                <MessageCircle size={23} className="text-brand" />

                <h3 className="text-lg font-bold">
                  Fan Chat
                </h3>
              </div>

              <p className="mt-3 text-sm text-muted">
                Join the conversation with cricket fans.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default App;