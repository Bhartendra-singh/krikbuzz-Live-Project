import { useState } from "react";

import {
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  LogIn,
  Radio,
  Trophy,
  Target,
  Sparkles,
  MessageCircle,
} from "lucide-react";

import Logo from "@/components/common/Logo";
import { useTheme } from "@/hooks/useTheme";

// Navigation menu items
const navLinks = [
  {
    name: "Live Match",
    id: "live-match",
    icon: Radio,
  },
  {
    name: "Predictions",
    id: "predictions",
    icon: Target,
  },
  {
    name: "Leaderboard",
    id: "leaderboard",
    icon: Trophy,
  },
  {
    name: "Ask AI",
    id: "ask-ai",
    icon: Sparkles,
  },
  {
    name: "Fan Chat",
    id: "fan-chat",
    icon: MessageCircle,
  },
];

function Navbar({ onLogin, onNotifications }) {
  const { isDark, toggleTheme } = useTheme();

  const [menuOpen, setMenuOpen] = useState(false);
  const [activeLink, setActiveLink] = useState("live-match");

  // Scroll to the selected section
  const handleNavigation = (id) => {
    const section = document.getElementById(id);

    if (section) {
      section.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

      setActiveLink(id);
    }

    setMenuOpen(false);
  };

  // Toggle mobile navigation menu
  const toggleMenu = () => {
    setMenuOpen(!menuOpen);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-app glass-panel">
      <div className="app-container">

        <div className="flex h-17 items-center justify-between gap-4 lg:h-20">

          {/* Brand logo */}
          <Logo />

          {/* Desktop navigation */}
          <nav
            className="hidden h-full items-center gap-7 xl:flex"
            aria-label="Main navigation"
          >
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = activeLink === link.id;

              return (
                <button
                  key={link.id}
                  onClick={() => handleNavigation(link.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={`relative flex h-full items-center gap-2
                    text-sm font-semibold transition-colors duration-200
                    ${
                      isActive
                        ? "text-brand"
                        : "text-secondary hover:text-brand"
                    }`}
                >
                  <Icon size={17} />

                  {link.name}

                  {/* Active navigation indicator */}
                  {isActive && (
                    <span
                      className="absolute bottom-0 left-0 h-[3px]
                      w-full rounded-t-full bg-[var(--primary)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Navbar actions */}
          <div className="flex items-center gap-1 sm:gap-3">

            {/* Theme switch */}
            <button
              onClick={toggleTheme}
              className="icon-button"
              aria-label={
                isDark ? "Enable light mode" : "Enable dark mode"
              }
              title={isDark ? "Light mode" : "Dark mode"}
            >
              {isDark ? (
                <Sun
                  size={21}
                  className="transition-transform duration-300 hover:rotate-45"
                />
              ) : (
                <Moon
                  size={21}
                  className="transition-transform duration-300 hover:-rotate-12"
                />
              )}
            </button>

            {/* Notifications */}
            <button
              onClick={onNotifications}
              disabled={!onNotifications}
              className="icon-button relative"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell size={21} />
            </button>

            {/* Divider */}
            <div className="hidden h-7 w-px bg-[var(--border)] sm:block" />

            {/* Sign in button */}
            <button
              onClick={onLogin}
              disabled={!onLogin}
              className="btn-primary hidden sm:inline-flex"
            >
              <LogIn size={17} />

              Sign In
            </button>

            {/* Mobile menu button */}
            <button
              onClick={toggleMenu}
              className="icon-button xl:hidden"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
            >
              {menuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

          </div>
        </div>

        {/* Mobile navigation */}
        {menuOpen && (
          <nav
            id="mobile-menu"
            aria-label="Mobile navigation"
            className="animate-slide-up border-t border-app py-4 xl:hidden"
          >
            <div className="flex flex-col gap-2">

              {navLinks.map((link) => {
                const Icon = link.icon;
                const isActive = activeLink === link.id;

                return (
                  <button
                    key={link.id}
                    onClick={() => handleNavigation(link.id)}
                    aria-current={isActive ? "location" : undefined}
                    className={`flex items-center gap-3 rounded-xl
                      px-4 py-3.5 text-sm font-semibold
                      transition-colors duration-200
                      ${
                        isActive
                          ? "bg-brand-soft text-brand"
                          : "text-secondary hover:bg-surface-secondary"
                      }`}
                  >
                    <Icon size={20} />

                    {link.name}
                  </button>
                );
              })}

              <div className="mt-3 border-t border-app pt-4 sm:hidden">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onLogin?.();
                  }}
                  disabled={!onLogin}
                  className="btn-primary w-full"
                >
                  <LogIn size={18} />

                  Sign In
                </button>
              </div>

            </div>
          </nav>
        )}

      </div>
    </header>
  );
}

export default Navbar;