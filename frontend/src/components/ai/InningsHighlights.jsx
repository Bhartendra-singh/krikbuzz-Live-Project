import {
  Sparkles,
  Trophy,
  Zap,
  Target,
  Clock,
} from "lucide-react";

// Different icons and colours for highlights
const highlightStyles = [
  {
    icon: Trophy,
    color: "text-yellow-500",
    background: "bg-yellow-500/10",
  },
  {
    icon: Zap,
    color: "text-brand",
    background: "bg-brand-soft",
  },
  {
    icon: Target,
    color: "text-blue-500",
    background: "bg-blue-500/10",
  },
];

function InningsHighlights({ match, loading = false }) {
  const highlights = match?.highlights || [];

  // Remove empty and duplicate highlights
  const validHighlights = [
    ...new Set(
      highlights
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ].slice(0, 3);

  return (
    <section
      id="innings-highlights"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Section heading */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">

          <div
            className="flex h-11 w-11 shrink-0 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <Sparkles size={23} className="text-brand" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Innings Highlights
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Key moments from the innings
            </p>
          </div>

        </div>

        <span
          className="flex items-center gap-1 rounded-lg
          bg-brand-soft px-2.5 py-1.5 text-xs
          font-bold text-brand"
        >
          <Sparkles size={14} />
          AI
        </span>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="space-y-4 p-5 sm:p-6">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="flex items-center gap-4"
            >
              <div
                className="skeleton h-12 w-12
                shrink-0 rounded-xl"
              />

              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Innings summary */}
      {!loading && match && validHighlights.length > 0 && (
        <div className="p-5 sm:p-6">

          <div
            className="mb-5 flex flex-wrap items-center
            justify-between gap-4 rounded-xl
            border border-app bg-surface-secondary p-4"
          >
            <div>
              <p className="text-xs font-medium text-muted">
                Innings {match.innings}
              </p>

              <h4 className="mt-1 text-lg font-bold text-main">
                {match.battingTeam}
              </h4>
            </div>

            <div className="text-right">
              <p className="numeric text-2xl font-extrabold text-brand">
                {match.runs}/{match.wickets}
              </p>

              <p className="mt-1 text-xs text-muted">
                {match.overs} Overs
              </p>
            </div>
          </div>

          {/* Highlight cards */}
          <div className="space-y-4">

            {validHighlights.map((highlight, index) => {
              const style = highlightStyles[index];
              const Icon = style.icon;

              return (
                <article
                  key={highlight}
                  className="animate-slide-up flex
                  items-start gap-4 rounded-xl border
                  border-app p-4 transition-colors
                  duration-200 hover:bg-surface-secondary"
                  style={{
                    animationDelay: `${index * 120}ms`,
                    animationFillMode: "both",
                  }}
                >
                  {/* Highlight icon */}
                  <div
                    className={`flex h-11 w-11 shrink-0
                      items-center justify-center rounded-xl
                      ${style.background}`}
                  >
                    <Icon
                      size={22}
                      className={style.color}
                    />
                  </div>

                  {/* Highlight description */}
                  <div className="min-w-0">
                    <span
                      className="text-[11px] font-bold
                      uppercase tracking-wider text-muted"
                    >
                      Highlight 0{index + 1}
                    </span>

                    <p
                      className="mt-1 break-anywhere text-sm
                      font-medium leading-6 text-main"
                    >
                      {highlight}
                    </p>
                  </div>
                </article>
              );
            })}

          </div>
        </div>
      )}

      {/* Empty state */}
      {!loading && validHighlights.length === 0 && (
        <div
          className="flex flex-col items-center
          justify-center px-6 py-10 text-center"
        >
          <div
            className="mb-4 flex h-16 w-16 items-center
            justify-center rounded-full bg-brand-soft"
          >
            <Clock size={30} className="text-brand" />
          </div>

          <h4 className="text-base font-semibold text-main">
            {match?.inningsCompleted
              ? "Highlights unavailable"
              : "Innings in progress"}
          </h4>

          <p className="mt-2 max-w-xs text-sm leading-6 text-muted">
            {match?.inningsCompleted
              ? "Highlights are not available for this innings yet."
              : "Key moments will appear here after the innings ends."}
          </p>
        </div>
      )}

      {/* Footer */}
      <div
        className="flex items-center justify-center
        gap-2 border-t border-app
        bg-surface-secondary px-4 py-3"
      >
        <Sparkles size={14} className="text-brand" />

        <span className="text-xs text-muted">
          Based on recorded match statistics
        </span>
      </div>
    </section>
  );
}

export default InningsHighlights;