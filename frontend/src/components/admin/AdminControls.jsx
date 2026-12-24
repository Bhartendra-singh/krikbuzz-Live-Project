import { useRef, useState } from "react";

import {
  ShieldCheck,
  Play,
  Loader2,
  Activity,
  CircleAlert,
} from "lucide-react";

import toast from "react-hot-toast";

import { useAuth } from "@/hooks/useAuth";
import { simulateDelivery } from "@/services/matchService";
import { getApiErrorMessage } from "@/services/api";

function AdminControls({ match, isConnected }) {
  const { isAdmin } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const requestInProgress = useRef(false);

  // Only show controls to admin users
  if (!isAdmin || !match) {
    return null;
  }

  const isLive = match.status === "LIVE";

  // Generate a new delivery
  const handleSimulation = async () => {
    if (requestInProgress.current || !isLive || !isConnected) {
      return;
    }

    try {
      requestInProgress.current = true;

      setLoading(true);
      setError("");

      const result = await simulateDelivery(match.id);

      toast.success(result.message);

    } catch (error) {
      const message = error.response
        ? getApiErrorMessage(error)
        : "Could not confirm the delivery. Check the live score.";

      setError(message);
    } finally {
      requestInProgress.current = false;
      setLoading(false);
    }
  };

  return (
    <section
      id="admin-controls"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Admin panel header */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5"
      >
        <div className="flex items-center gap-3">

          <div
            className="flex h-11 w-11 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <ShieldCheck size={24} className="text-brand" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Match Controls
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Manage live match simulation
            </p>
          </div>
        </div>

        <span
          className="rounded-lg bg-brand-soft px-3
          py-1.5 text-xs font-bold text-brand"
        >
          ADMIN
        </span>
      </div>

      <div className="space-y-5 p-5">

        {/* Match information */}
        <div
          className="rounded-xl border border-app
          bg-surface-secondary p-4"
        >
          <div className="flex items-center justify-between">

            <span className="text-sm text-muted">
              Match Status
            </span>

            <div className="flex items-center gap-2">
              {isLive && <span className="live-dot" />}

              <span
                className={`text-xs font-bold ${
                  isLive
                    ? "text-[var(--success)]"
                    : "text-muted"
                }`}
              >
                {match.status}
              </span>
            </div>
          </div>

          <div
            className="mt-4 grid grid-cols-3 gap-3
            border-t border-app pt-4"
          >
            <div>
              <p className="text-xs text-muted">
                Round
              </p>

              <p className="mt-1 text-lg font-bold text-main">
                {match.round}
              </p>
            </div>

            <div className="text-center">
              <p className="text-xs text-muted">
                Innings
              </p>

              <p className="mt-1 text-lg font-bold text-main">
                {match.innings}
              </p>
            </div>

            <div className="text-right">
              <p className="text-xs text-muted">
                Sequence
              </p>

              <p className="numeric mt-1 text-lg font-bold text-brand">
                {match.seq}
              </p>
            </div>
          </div>
        </div>

        {/* WebSocket connection status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity size={17} className="text-muted" />

            <span className="text-sm text-secondary">
              Live Connection
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected
                  ? "bg-emerald-500"
                  : "bg-red-500"
              }`}
            />

            <span
              className={`text-xs font-semibold ${
                isConnected
                  ? "text-[var(--success)]"
                  : "text-[var(--danger)]"
              }`}
            >
              {isConnected ? "Connected" : "Disconnected"}
            </span>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl
            border border-red-500/20 bg-red-500/10
            p-3 text-sm text-[var(--danger)]"
          >
            <CircleAlert size={18} className="shrink-0" />

            <span>{error}</span>
          </div>
        )}

        {/* Manual simulation button */}
        <button
          type="button"
          onClick={handleSimulation}
          disabled={loading || !isLive || !isConnected}
          className="btn-primary w-full"
        >
          {loading ? (
            <>
              <Loader2 size={19} className="animate-spin" />
              Simulating...
            </>
          ) : (
            <>
              <Play size={19} fill="currentColor" />
              Simulate Delivery
            </>
          )}
        </button>

        {/* Connection warning */}
        {!isConnected && (
          <p className="text-center text-xs text-[var(--warning)]">
            Waiting for the live connection to recover.
          </p>
        )}

        <p className="text-center text-xs leading-5 text-muted">
          Generate an additional delivery without stopping
          the automatic simulator.
        </p>

      </div>
    </section>
  );
}

export default AdminControls;