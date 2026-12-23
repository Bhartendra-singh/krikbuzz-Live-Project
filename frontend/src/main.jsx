import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import App from "./App";
import "./index.css";

import { ThemeProvider } from "@/context/ThemeContext";
import { registerServiceWorker } from "@/services/notificationService";

// Register service worker after page loads
window.addEventListener("load", () => {
  registerServiceWorker().catch((error) => {
    console.error("Service worker registration failed:", error);
  });
});

// Render application
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />

        <Toaster
          position="top-right"
          gutter={12}
          toastOptions={{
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
          }}
        />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);