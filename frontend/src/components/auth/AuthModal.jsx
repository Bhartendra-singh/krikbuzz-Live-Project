import { useEffect, useRef, useState } from "react";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";

import { X } from "lucide-react";

import Logo from "@/components/common/Logo";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";

function AuthDialog({ onClose, initialMode }) {
  const [mode, setMode] = useState(initialMode);

  const dialogRef = useRef(null);
  const contentRef = useRef(null);

  const reduceMotion = useReducedMotion();

  const isLogin = mode === "login";

  // Open modal and prevent background scrolling
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;

    dialog.showModal();

    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Focus the first input when switching forms
  useEffect(() => {
    const firstInput = contentRef.current?.querySelector("input");

    firstInput?.focus();
  }, [mode]);

  // Close modal when clicking outside
  const handleOutsideClick = (event) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  // Close modal using Escape key
  const handleCancel = (event) => {
    event.preventDefault();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      aria-label={isLogin ? "Sign in" : "Create account"}
      className="fixed inset-0 m-0 h-dvh max-h-none
      w-full max-w-none overflow-hidden bg-transparent
      p-0 text-main backdrop:bg-transparent"
    >
      {/* Background overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{
          duration: reduceMotion ? 0 : 0.2,
        }}
        onClick={handleOutsideClick}
        className="flex h-full w-full items-center
        justify-center overflow-y-auto bg-black/65
        p-4 backdrop-blur-md"
      >
        {/* Modal container */}
        <motion.div
          ref={contentRef}
          initial={{
            opacity: 0,
            scale: reduceMotion ? 1 : 0.95,
            y: reduceMotion ? 0 : 25,
          }}
          animate={{
            opacity: 1,
            scale: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
            scale: reduceMotion ? 1 : 0.95,
            y: reduceMotion ? 0 : 20,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.25,
            ease: "easeOut",
          }}
          className="relative max-h-[92dvh] w-full
          max-w-[460px] overflow-y-auto rounded-3xl
          border border-app bg-surface shadow-2xl"
        >
          {/* Decorative top line */}
          <div
            className="h-1 w-full bg-gradient-to-r
            from-transparent via-[var(--primary)]
            to-transparent"
          />

          {/* Background glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute
            -right-16 -top-16 h-48 w-48
            rounded-full bg-brand-soft blur-3xl"
          />

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="icon-button absolute right-3
            top-3 z-10"
          >
            <X size={22} />
          </button>

          <div className="relative px-6 pb-7 pt-8 sm:px-9 sm:pb-9">

            {/* Brand logo */}
            <div className="mb-7 flex justify-center">
              <Logo />
            </div>

            {/* Login and signup forms */}
            <motion.div
              key={mode}
              initial={{
                opacity: 0,
                x: reduceMotion ? 0 : isLogin ? -15 : 15,
              }}
              animate={{
                opacity: 1,
                x: 0,
              }}
              transition={{
                duration: reduceMotion ? 0 : 0.2,
              }}
            >
              {isLogin ? (
                <LoginForm
                  onSuccess={onClose}
                  onSwitchToSignup={() => setMode("signup")}
                />
              ) : (
                <SignupForm
                  onSuccess={onClose}
                  onSwitchToLogin={() => setMode("login")}
                />
              )}
            </motion.div>

          </div>
        </motion.div>
      </motion.div>
    </dialog>
  );
}

function AuthModal({
  isOpen,
  onClose,
  initialMode = "login",
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <AuthDialog
          key="auth-dialog"
          onClose={onClose}
          initialMode={initialMode}
        />
      )}
    </AnimatePresence>
  );
}

export default AuthModal;