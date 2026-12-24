import { useEffect, useRef, useState } from "react";

import {
  ChevronDown,
  Target,
  Trophy,
  Bell,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { AnimatePresence, motion } from "motion/react";
import toast from "react-hot-toast";

import { useAuth } from "@/hooks/useAuth";

// Get user's initials for profile avatar
function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function UserMenu({ onNotifications, onPredictions }) {
  const { user, logout, isAdmin } = useAuth();

  const [isOpen, setIsOpen] = useState(false);

  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );

      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  // Scroll to a section on the homepage
  const goToSection = (sectionId) => {
    const section = document.getElementById(sectionId);

    if (section) {
      section.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }

    setIsOpen(false);
  };

  // Logout current user
  const handleLogout = () => {
    logout();

    setIsOpen(false);

    toast.success("Logged out successfully!");
  };

  if (!user) return null;

  return (
    <div
      ref={menuRef}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      {/* Profile button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="User profile"
        aria-expanded={isOpen}
        aria-controls="user-dropdown"
        className="flex items-center gap-2 rounded-xl
        border border-app bg-surface-secondary
        p-1.5 transition-colors hover:border-[var(--primary)]"
      >
        {/* Profile avatar */}
        <div
          className="flex h-9 w-9 shrink-0 items-center
          justify-center rounded-full bg-[var(--primary)]
          text-sm font-bold text-[var(--primary-text)]"
        >
          {getInitials(user.name)}
        </div>

        {/* User name */}
        <span
          className="hidden max-w-28 truncate
          text-sm font-semibold text-main lg:block"
        >
          {user.name.split(" ")[0]}
        </span>

        <ChevronDown
          size={17}
          className={`hidden text-muted transition-transform
            duration-200 sm:block ${
              isOpen ? "rotate-180" : ""
            }`}
        />
      </button>

      {/* Profile dropdown */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="user-dropdown"
            initial={{
              opacity: 0,
              y: -8,
              scale: 0.97,
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: -8,
              scale: 0.97,
            }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 top-full z-50
            mt-3 w-72 max-w-[80vw] overflow-hidden
            rounded-2xl border border-app bg-surface
            shadow-2xl"
          >
            {/* User information */}
            <div className="border-b border-app p-5">

              <div className="flex items-center gap-3">

                <div
                  className="flex h-12 w-12 shrink-0
                  items-center justify-center rounded-full
                  bg-brand-soft text-lg font-bold text-brand"
                >
                  {getInitials(user.name)}
                </div>

                <div className="min-w-0">
                  <h4 className="truncate text-sm font-bold text-main">
                    {user.name}
                  </h4>

                  <p className="mt-1 truncate text-xs text-muted">
                    {user.email}
                  </p>

                  {/* User role */}
                  <div
                    className="mt-2 inline-flex items-center
                    gap-1 rounded-md bg-brand-soft
                    px-2 py-1 text-[10px] font-bold text-brand"
                  >
                    {isAdmin ? (
                      <ShieldCheck size={13} />
                    ) : (
                      <UserRound size={13} />
                    )}

                    {isAdmin ? "ADMIN" : "FAN"}
                  </div>
                </div>

              </div>
            </div>

            {/* Menu options */}
            <div className="space-y-1 p-2">

              {/* My predictions */}
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);

                  if (onPredictions) {
                    onPredictions();
                  } else {
                    goToSection("predictions");
                  }
                }}
                className="flex w-full items-center gap-3
                rounded-xl px-4 py-3 text-left text-sm
                font-medium text-secondary transition-colors
                hover:bg-surface-secondary hover:text-brand"
              >
                <Target size={19} />

                My Predictions
              </button>

              {/* Leaderboard */}
              <button
                type="button"
                onClick={() => goToSection("leaderboard")}
                className="flex w-full items-center gap-3
                rounded-xl px-4 py-3 text-left text-sm
                font-medium text-secondary transition-colors
                hover:bg-surface-secondary hover:text-brand"
              >
                <Trophy size={19} />

                Leaderboard
              </button>

              {/* Notification settings */}
              <button
                type="button"
                disabled={!onNotifications}
                onClick={() => {
                  setIsOpen(false);
                  onNotifications?.();
                }}
                className="flex w-full items-center gap-3
                rounded-xl px-4 py-3 text-left text-sm
                font-medium text-secondary transition-colors
                hover:bg-surface-secondary hover:text-brand"
              >
                <Bell size={19} />

                Notifications
              </button>

            </div>

            {/* Logout */}
            <div className="border-t border-app p-2">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3
                rounded-xl px-4 py-3 text-left text-sm
                font-semibold text-[var(--danger)]
                transition-colors hover:bg-red-500/10"
              >
                <LogOut size={19} />

                Log Out
              </button>
            </div>

          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default UserMenu;