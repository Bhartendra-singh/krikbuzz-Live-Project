import { useEffect, useRef, useState } from "react";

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
import UserMenu from "@/components/auth/UserMenu";

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/hooks/useAuth";

// Navigation links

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

function Navbar({
  onLogin,
  onNotifications,
  onPredictions,
}) {
  const { isDark, toggleTheme } = useTheme();

  const { isAuthenticated, loading } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);

  const [activeLink, setActiveLink] = useState("live-match");

  const navbarRef = useRef(null);
  const menuButtonRef = useRef(null);

  // Close mobile menu when clicking outside

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutsideClick(event) {
      if (
        navbarRef.current &&
        !navbarRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    // Close menu using Escape key

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  // Close mobile menu when switching to desktop

  useEffect(() => {
    function handleResize() {
      if (window.innerWidth >= 1280) {
        setMenuOpen(false);
      }
    }

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Scroll to the selected section

  function handleNavigation(id) {
    const section = document.getElementById(id);

    setMenuOpen(false);

    if (!section) return;

    setActiveLink(id);

    requestAnimationFrame(() => {
      const navbarHeight = navbarRef.current?.offsetHeight || 80;

      const sectionPosition =
        section.getBoundingClientRect().top + window.scrollY;

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      window.scrollTo({
        top: sectionPosition - navbarHeight - 16,
        behavior: reduceMotion ? "instant" : "smooth",
      });
    });

    // Update browser URL without refreshing the page

    window.history.replaceState(
      window.history.state,
      "",
      "#" + id
    );
  }

  // Open login modal

  function handleLogin() {
    setMenuOpen(false);
    onLogin?.();
  }

  // Open notification settings

  function handleNotifications() {
    setMenuOpen(false);

    if (!isAuthenticated) {
      onLogin?.();
      return;
    }

    onNotifications?.();
  }

  // Open user prediction history

  function handlePredictions() {
    setMenuOpen(false);

    if (!isAuthenticated) {
      onLogin?.();
      return;
    }

    onPredictions?.();
  }

  // Toggle mobile navigation

  function toggleMenu() {
    setMenuOpen((previous) => !previous);
  }

  return (
    <header
      ref={navbarRef}
      className="sticky top-0 z-50 border-b border-app glass-panel"
    >
      <div className="app-container">

        <div className="flex h-17 items-center justify-between gap-2 lg:h-20">

          {/* Brand logo */}

          <div className="min-w-0">
            <Logo />
          </div>

          {/* Desktop navigation */}

          <nav
            className="hidden h-full items-center gap-6 xl:flex 2xl:gap-8"
            aria-label="Main navigation"
          >
            {navLinks.map((link) => {
              const Icon = link.icon;

              const isActive = activeLink === link.id;

              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => handleNavigation(link.id)}
                  aria-current={isActive ? "location" : undefined}
                  className={`relative flex h-full items-center gap-2
                    whitespace-nowrap text-sm font-semibold
                    cursor-pointer transition-colors duration-200
                    ${
                      isActive
                        ? "text-brand"
                        : "text-secondary hover:text-brand"
                    }`}
                >
                  <Icon size={17} aria-hidden="true" />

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

          <div className="flex shrink-0 items-center gap-1 sm:gap-3">

            {/* Theme switch */}

            <button
              type="button"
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
                  aria-hidden="true"
                  className="transition-transform duration-300 hover:rotate-45"
                />
              ) : (
                <Moon
                  size={21}
                  aria-hidden="true"
                  className="transition-transform duration-300 hover:-rotate-12"
                />
              )}
            </button>

            {/* Notification bell */}

            <button
              type="button"
              onClick={handleNotifications}
              disabled={loading}
              className="icon-button relative"
              aria-label="Notification settings"
              title="Notifications"
            >
              <Bell size={21} aria-hidden="true" />
            </button>

            {/* Divider */}

            <div className="hidden h-7 w-px bg-[var(--border)] sm:block" />

            {/* User authentication */}

            {loading ? (
              <div
                className="skeleton h-10 w-10 rounded-full"
                role="status"
                aria-label="Loading profile"
              />
            ) : isAuthenticated ? (
              <UserMenu
                onNotifications={handleNotifications}
                onPredictions={handlePredictions}
              />
            ) : (
              <button
                type="button"
                onClick={handleLogin}
                disabled={!onLogin}
                className="btn-primary hidden sm:inline-flex"
              >
                <LogIn size={17} aria-hidden="true" />

                Sign In
              </button>
            )}

            {/* Mobile menu button */}

            <button
              ref={menuButtonRef}
              type="button"
              onClick={toggleMenu}
              className="icon-button xl:hidden"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
            >
              {menuOpen ? (
                <X size={24} aria-hidden="true" />
              ) : (
                <Menu size={24} aria-hidden="true" />
              )}
            </button>

          </div>

        </div>

        {/* Mobile navigation */}

        {menuOpen && (
          <nav
            id="mobile-menu"
            aria-label="Mobile navigation"
            className="animate-slide-up border-t border-app
            py-4 xl:hidden max-h-[75dvh] overflow-y-auto"
          >
            <div className="flex flex-col gap-2">

              {navLinks.map((link) => {
                const Icon = link.icon;

                const isActive = activeLink === link.id;

                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => handleNavigation(link.id)}
                    aria-current={isActive ? "location" : undefined}
                    className={`flex items-center gap-3 rounded-xl
                      px-4 py-3.5 text-sm font-semibold cursor-pointer
                      transition-colors duration-200
                      ${
                        isActive
                          ? "bg-brand-soft text-brand"
                          : "text-secondary hover:bg-surface-secondary"
                      }`}
                  >
                    <Icon size={20} aria-hidden="true" />

                    {link.name}
                  </button>
                );
              })}

              {/* Mobile sign in button */}

              {!loading && !isAuthenticated && (
                <div className="mt-3 border-t border-app pt-4 sm:hidden">
                  <button
                    type="button"
                    onClick={handleLogin}
                    disabled={!onLogin}
                    className="btn-primary w-full"
                  >
                    <LogIn size={18} aria-hidden="true" />

                    Sign In
                  </button>
                </div>
              )}

            </div>
          </nav>
        )}

      </div>
    </header>
  );
}

export default Navbar;