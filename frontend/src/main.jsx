import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";

// Main application
import App from "./App";

// Global styles
import "./index.css";

// Context providers
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";

// Error handling
import ErrorBoundary from "@/components/common/ErrorBoundary";

// Service worker
import {
  registerServiceWorker,
} from "@/services/notificationService";

// ========================================
// REGISTER SERVICE WORKER
// ========================================

window.addEventListener("load", () => {
  registerServiceWorker().catch((error) => {
    console.error(
      "Service worker registration failed:",
      error
    );
  });
});

// ========================================
// TOAST NOTIFICATION SETTINGS
// ========================================

const toastOptions = {
  duration: 3000,

  style: {
    background: "var(--surface)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: "12px",
    padding: "14px 18px",
    fontSize: "14px",
    fontWeight: 500,
    boxShadow: "var(--shadow-card)",
  },

  success: {
    duration: 3000,

    iconTheme: {
      primary: "#10b981",
      secondary: "#ffffff",
    },
  },

  error: {
    duration: 4000,

    iconTheme: {
      primary: "#ef4444",
      secondary: "#ffffff",
    },
  },

  loading: {
    iconTheme: {
      primary: "#84cc16",
      secondary: "#ffffff",
    },
  },
};

// ========================================
// RENDER APPLICATION
// ========================================

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>

            <App />

            <Toaster
              position="top-right"
              gutter={12}
              toastOptions={toastOptions}
            />

          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>
);