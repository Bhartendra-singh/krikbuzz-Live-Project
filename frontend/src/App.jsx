import { useEffect, useRef, useState } from "react";

import {
  X,
  Target,
} from "lucide-react";

// Layout components
import Navbar from "@/components/layout/Navbar";
import BottomNav from "@/components/layout/BottomNav";

// Main page
import HomePage from "@/pages/HomePage";

// Authentication
import AuthModal from "@/components/auth/AuthModal";

// Notifications
import NotificationSettings from "@/components/notifications/NotificationSettings";

// Predictions
import PredictionHistory from "@/components/predictions/PredictionHistory";

// Custom hooks
import { useAuth } from "@/hooks/useAuth";

// Configuration
import { DEFAULT_MATCH_ID } from "@/constants/config";

// ========================================
// PREDICTION HISTORY MODAL
// ========================================

function PredictionHistoryModal({
  onClose,
  refreshKey,
}) {
  const dialogRef = useRef(null);

  // Open modal and prevent background scrolling

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    const previousOverflow =
      document.body.style.overflow;

    dialog.showModal();

    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();

      document.body.style.overflow =
        previousOverflow;
    };
  }, []);

  // Close modal when clicking outside

  function handleBackdropClick(event) {
    if (event.target === event.currentTarget) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="prediction-history-title"
      className="
        m-auto w-[92%] max-w-2xl
        max-h-[85dvh] overflow-hidden
        rounded-2xl border border-app
        bg-surface text-main
        shadow-2xl
        backdrop:bg-black/70
        backdrop:backdrop-blur-sm
      "
    >
      <div className="flex max-h-[85dvh] flex-col">

        {/* Modal header */}

        <div
          className="
            flex items-center justify-between
            gap-4 border-b border-app
            px-5 py-5 sm:px-6
          "
        >
          <div className="flex items-center gap-3">

            <div
              className="
                flex h-11 w-11
                items-center justify-center
                rounded-xl bg-brand-soft
              "
            >
              <Target
                size={23}
                className="text-brand"
                aria-hidden="true"
              />
            </div>

            <div>
              <h2
                id="prediction-history-title"
                className="text-lg font-bold text-main"
              >
                My Predictions
              </h2>

              <p className="mt-1 text-xs text-secondary">
                Track your predictions and earned points.
              </p>
            </div>

          </div>

          {/* Close button */}

          <button
            type="button"
            onClick={onClose}
            className="icon-button"
            aria-label="Close prediction history"
          >
            <X size={22} />
          </button>

        </div>

        {/* Prediction history */}

        <div className="overflow-y-auto p-4 sm:p-6">
          <PredictionHistory
            matchId={DEFAULT_MATCH_ID}
            refreshKey={refreshKey}
          />
        </div>

      </div>
    </dialog>
  );
}

// ========================================
// MAIN APPLICATION
// ========================================

function App() {
  const {
    user,
    isAuthenticated,
  } = useAuth();

  // Manage all application modals

  const [activeModal, setActiveModal] = useState(null);

  // Update prediction history after submission

  const [predictionRefreshKey, setPredictionRefreshKey] =
    useState(0);

  // ======================================
  // OPEN LOGIN MODAL
  // ======================================

  function openLogin() {
    setActiveModal("login");
  }

  // ======================================
  // OPEN NOTIFICATION SETTINGS
  // ======================================

  function openNotifications() {
    if (!isAuthenticated) {
      openLogin();
      return;
    }

    setActiveModal("notifications");
  }

  // ======================================
  // OPEN PREDICTION HISTORY
  // ======================================

  function openPredictions() {
    if (!isAuthenticated) {
      openLogin();
      return;
    }

    setActiveModal("predictions");
  }

  // ======================================
  // CLOSE CURRENT MODAL
  // ======================================

  function closeModal() {
    setActiveModal(null);
  }

  // ======================================
  // HANDLE SUCCESSFUL PREDICTION
  // ======================================

  function handlePredictionSuccess() {
    setPredictionRefreshKey(
      (previous) => previous + 1
    );
  }

  // ======================================
  // APPLICATION LAYOUT
  // ======================================

  return (
    <div className="min-h-screen bg-app text-main">

      {/* Skip navigation for keyboard users */}

      <a
        href="#main-content"
        className="
          sr-only focus:not-sr-only
          focus:fixed focus:left-4
          focus:top-4 focus:z-[100]
          focus:rounded-lg focus:bg-surface
          focus:px-5 focus:py-3
          focus:text-brand
          focus:shadow-lg
        "
      >
        Skip to main content
      </a>

      {/* Top navigation */}

      <Navbar
        onLogin={openLogin}
        onNotifications={openNotifications}
        onPredictions={openPredictions}
      />

      {/* Main cricket dashboard */}

      <HomePage
        onLogin={openLogin}
        onPredictionSuccess={handlePredictionSuccess}
      />

      {/* Mobile bottom navigation */}

      <BottomNav />

      {/* Login and signup modal */}

      <AuthModal
        isOpen={
          activeModal === "login" &&
          !isAuthenticated
        }
        onClose={closeModal}
        initialMode="login"
      />

      {/* Notification settings */}

      <NotificationSettings
        isOpen={
          activeModal === "notifications" &&
          isAuthenticated
        }
        onClose={closeModal}
        onLogin={openLogin}
      />

      {/* User prediction history */}

      {activeModal === "predictions" &&
        isAuthenticated && (
          <PredictionHistoryModal
            key={user?.id}
            onClose={closeModal}
            refreshKey={predictionRefreshKey}
          />
        )}

    </div>
  );
}

export default App;