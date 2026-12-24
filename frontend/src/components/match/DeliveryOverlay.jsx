import { useEffect, useState } from "react";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";

import {
  Trophy,
  Zap,
  Flame,
  Crosshair,
  Sparkles,
} from "lucide-react";

// Styles for different cricket events
const celebrations = {
  four: {
    title: "FOUR",
    subtitle: "Beautiful boundary!",
    icon: Zap,
    color: "#38bdf8",
    background: "#082f49",
  },

  six: {
    title: "SIX",
    subtitle: "Into the stands!",
    icon: Flame,
    color: "#c6ff00",
    background: "#142800",
  },

  wicket: {
    title: "WICKET",
    subtitle: "A breakthrough!",
    icon: Crosshair,
    color: "#fb7185",
    background: "#4c0519",
  },

  freeHit: {
    title: "FREE HIT",
    subtitle: "No ball! Free hit coming up",
    icon: Zap,
    color: "#fbbf24",
    background: "#451a03",
  },

  result: {
    title: "MATCH OVER",
    subtitle: "Match completed",
    icon: Trophy,
    color: "#facc15",
    background: "#422006",
  },
};

// Identify the delivery event
function getHighlight(ball) {
  // Stored replay deliveries have a smaller score object
  if (ball?.type !== "ball" || !Array.isArray(ball.score?.bat)) {
    return null;
  }

  // Give match result priority
  if (ball.innings === 2 && ball.score.ended) {
    return "result";
  }

  if (ball.wicket) {
    return "wicket";
  }

  if (
    ball.code === "Nb" &&
    ball.score.free &&
    !ball.score.ended
  ) {
    return "freeHit";
  }

  if (ball.code === "4") {
    return "four";
  }

  if (ball.code === "6") {
    return "six";
  }

  return null;
}

function DeliveryCelebration({ ball, eventType }) {
  const [visible, setVisible] = useState(true);

  const reduceMotion = useReducedMotion();

  const celebration = celebrations[eventType];

  const Icon = celebration.icon;

  // Hide animation automatically
  useEffect(() => {
    const duration = eventType === "result" ? 2200 : 1500;

    const timer = setTimeout(() => {
      setVisible(false);
    }, duration);

    return () => clearTimeout(timer);
  }, [eventType]);

  // Show information from the actual delivery
  const getSubtitle = () => {
    if (eventType === "result") {
      return typeof ball.score.result === "string"
        ? ball.score.result
        : celebration.subtitle;
    }

    if (eventType === "wicket") {
      return `${ball.batter} is OUT!`;
    }

    if (eventType === "four" || eventType === "six") {
      return `${ball.batter} • ${celebration.subtitle}`;
    }

    return celebration.subtitle;
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.2,
          }}
          className="pointer-events-none fixed inset-0 z-40
          flex items-center justify-center px-5"
        >
          {/* Background glow */}
          {!reduceMotion && (
            <div
              className="absolute h-72 w-72 rounded-full
              opacity-25 blur-3xl sm:h-96 sm:w-96"
              style={{
                backgroundColor: celebration.color,
              }}
            />
          )}

          {/* Celebration card */}
          <motion.div
            initial={{
              opacity: 0,
              scale: reduceMotion ? 1 : 0.6,
              y: reduceMotion ? 0 : 40,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              scale: reduceMotion ? 1 : 1.15,
              y: reduceMotion ? 0 : -25,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.3,
              ease: "easeOut",
            }}
            className="relative w-full max-w-sm
            overflow-hidden rounded-3xl border
            px-6 py-8 text-center shadow-2xl"
            style={{
              background: `linear-gradient(
                135deg,
                ${celebration.background},
                #070b14
              )`,
              borderColor: `${celebration.color}66`,
            }}
          >
            {/* Decorative sparkle */}
            <Sparkles
              size={85}
              aria-hidden="true"
              className="absolute -right-3 -top-3 opacity-10"
              style={{
                color: celebration.color,
              }}
            />

            {/* Event icon */}
            <motion.div
              initial={{
                rotate: reduceMotion ? 0 : -25,
                scale: reduceMotion ? 1 : 0.5,
              }}
              animate={{
                rotate: 0,
                scale: 1,
              }}
              transition={{
                duration: reduceMotion ? 0 : 0.35,
              }}
              className="mx-auto mb-4 flex h-16 w-16
              items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `${celebration.color}20`,
              }}
            >
              <Icon
                size={36}
                style={{
                  color: celebration.color,
                }}
              />
            </motion.div>

            {/* Delivery title */}
            <h2
              className="font-display text-6xl font-extrabold
              italic tracking-tight sm:text-7xl"
              style={{
                color: celebration.color,
              }}
            >
              {celebration.title}
            </h2>

            {/* Player information */}
            <p className="mt-3 text-base font-semibold text-white">
              {getSubtitle()}
            </p>

            {/* Updated score */}
            <div
              className="mt-5 flex items-center justify-center
              gap-3 border-t border-white/10 pt-4"
            >
              <span className="text-sm text-slate-300">
                Score
              </span>

              <span className="text-xl font-bold text-white">
                {ball.score.runs}/{ball.score.wickets}
              </span>

              <span className="text-sm text-slate-300">
                ({ball.score.overs} ov)
              </span>
            </div>

            {/* Animation progress bar */}
            {!reduceMotion && (
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{
                  duration: eventType === "result" ? 2.2 : 1.5,
                  ease: "linear",
                }}
                className="absolute bottom-0 left-0
                h-1 w-full origin-left"
                style={{
                  backgroundColor: celebration.color,
                }}
              />
            )}

          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function DeliveryOverlay({ latestBall }) {
  const eventType = getHighlight(latestBall);

  if (!eventType) {
    return null;
  }

  return (
    <DeliveryCelebration
      key={`${latestBall.matchId}-${latestBall.seq}`}
      ball={latestBall}
      eventType={eventType}
    />
  );
}

export default DeliveryOverlay;