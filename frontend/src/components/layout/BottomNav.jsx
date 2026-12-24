import { useEffect, useState } from "react";

import {
  Radio,
  Target,
  Trophy,
  MessageCircle,
  Sparkles,
} from "lucide-react";

import { motion, useReducedMotion } from "motion/react";

// Mobile navigation items
const navItems = [
  {
    id: "live-match",
    label: "Match",
    icon: Radio,
  },
  {
    id: "predictions",
    label: "Predict",
    icon: Target,
  },
  {
    id: "leaderboard",
    label: "Leaders",
    icon: Trophy,
  },
  {
    id: "fan-chat",
    label: "Chat",
    icon: MessageCircle,
  },
  {
    id: "ask-ai",
    label: "Ask AI",
    icon: Sparkles,
  },
];

function BottomNav() {
  const [activeTab, setActiveTab] = useState("live-match");

  const reduceMotion = useReducedMotion();

  // Scroll to the selected section
  const handleNavigation = (id) => {
    const section = document.getElementById(id);

    if (!section) return;

    setActiveTab(id);

    section.scrollIntoView({
      behavior: reduceMotion ? "instant" : "smooth",
      block: "start",
    });
  };

  // Update active tab while scrolling
  useEffect(() => {
    const handleScroll = () => {
      if (window.innerWidth >= 1280) return;

      const sections = navItems
        .map((item) => {
          const element = document.getElementById(item.id);

          if (!element) return null;

          return {
            id: item.id,
            top: element.getBoundingClientRect().top,
          };
        })
        .filter(Boolean);

      if (!sections.length) return;

      const visibleSections = sections.filter(
        (section) => section.top <= 120
      );

      visibleSections.sort((a, b) => b.top - a.top);

      const currentSection = visibleSections[0];

      if (currentSection) {
        setActiveTab(currentSection.id);
      } else {
        setActiveTab("live-match");
      }
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <nav
      aria-label="Mobile navigation"
      className="safe-bottom glass-panel fixed inset-x-0
      bottom-0 z-40 border-t border-app xl:hidden"
    >
      <div
        className="mx-auto flex h-[72px] max-w-xl
        items-center justify-around px-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;

          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigation(item.id)}
              aria-label={item.label}
              aria-current={isActive ? "location" : undefined}
              className="relative flex h-full flex-1
              flex-col items-center justify-center
              gap-1 rounded-xl"
            >
              {/* Active tab indicator */}
              {isActive && (
                <motion.div
                  layoutId="bottom-nav-indicator"
                  className="absolute top-0 h-[3px] w-10
                  rounded-b-full bg-[var(--primary)]"
                  transition={{
                    type: "spring",
                    stiffness: 400,
                    damping: 30,
                    duration: reduceMotion ? 0 : undefined,
                  }}
                />
              )}

              {/* Navigation icon */}
              <motion.div
                animate={{
                  scale: isActive && !reduceMotion ? 1.1 : 1,
                  y: isActive && !reduceMotion ? -2 : 0,
                }}
                transition={{
                  duration: reduceMotion ? 0 : 0.2,
                }}
                className={`flex h-9 w-11 items-center
                  justify-center rounded-xl ${
                    isActive
                      ? "bg-brand-soft text-brand"
                      : "text-muted"
                  }`}
              >
                <Icon
                  size={21}
                  strokeWidth={isActive ? 2.5 : 2}
                />
              </motion.div>

              {/* Navigation label */}
              <span
                className={`text-[11px] transition-colors ${
                  isActive
                    ? "font-bold text-brand"
                    : "font-medium text-muted"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default BottomNav;