import { useEffect, useRef, useState } from "react";

import {
  Wifi,
  WifiOff,
  RefreshCw,
  Clock,
  CircleAlert,
} from "lucide-react";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";

import toast from "react-hot-toast";

import { CONNECTION_STATUS } from "@/constants/config";
import { getLastUpdatedText } from "@/services/offlineService";

// Network status messages
const statusConfig = {
  [CONNECTION_STATUS.OFFLINE]: {
    title: "You are offline",
    description: "Waiting for your internet connection.",
    icon: WifiOff,
    color: "text-[var(--danger)]",
    background: "bg-red-500/10",
    border: "border-red-500/20",
  },

  [CONNECTION_STATUS.RECONNECTING]: {
    title: "Reconnecting...",
    description: "Trying to restore the live match connection.",
    icon: RefreshCw,
    color: "text-[var(--warning)]",
    background: "bg-yellow-500/10",
    border: "border-yellow-500/20",
  },

  [CONNECTION_STATUS.CONNECTING]: {
    title: "Connecting...",
    description: "Connecting to the live match server.",
    icon: RefreshCw,
    color: "text-[var(--info)]",
    background: "bg-blue-500/10",
    border: "border-blue-500/20",
  },

  [CONNECTION_STATUS.DISCONNECTED]: {
    title: "Connection lost",
    description: "Live updates are temporarily unavailable.",
    icon: CircleAlert,
    color: "text-[var(--danger)]",
    background: "bg-red-500/10",
    border: "border-red-500/20",
  },
};

function NetworkStatus({ connectionStatus, lastUpdated }) {
  const [online, setOnline] = useState(navigator.onLine);

  const [updatedTime, setUpdatedTime] = useState("");

  const connectionLost = useRef(false);

  const reduceMotion = useReducedMotion();

  // Check browser internet connectivity
  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
    };

    const handleOffline = () => {
      setOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Determine current connection status
  const currentStatus = online
    ? connectionStatus
    : CONNECTION_STATUS.OFFLINE;

  const isConnected =
    currentStatus === CONNECTION_STATUS.CONNECTED;

  const isConnecting =
    currentStatus === CONNECTION_STATUS.CONNECTING ||
    currentStatus === CONNECTION_STATUS.RECONNECTING;

  // Show notification when connection is restored
  useEffect(() => {
    if (
      currentStatus === CONNECTION_STATUS.OFFLINE ||
      currentStatus === CONNECTION_STATUS.DISCONNECTED ||
      currentStatus === CONNECTION_STATUS.RECONNECTING
    ) {
      connectionLost.current = true;
    }

    if (isConnected && connectionLost.current) {
      toast.success("Connection restored. Live updates resumed.", {
        id: "connection-restored",
        duration: 3000,
        icon: <Wifi size={20} className="text-emerald-500" />,
      });

      connectionLost.current = false;
    }
  }, [currentStatus, isConnected]);

  // Update offline timestamp every five seconds
  useEffect(() => {
    if (isConnected || !lastUpdated) return;

    const updateTime = () => {
      setUpdatedTime(getLastUpdatedText(lastUpdated));
    };

    const initialTimer = setTimeout(updateTime, 0);

    const interval = setInterval(updateTime, 5000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [lastUpdated, isConnected]);

  const status = statusConfig[currentStatus];

  const Icon = status?.icon;

  return (
    <AnimatePresence>
      {!isConnected && status && (
        <motion.div
          key={currentStatus}
          role="status"
          aria-live="polite"
          initial={{
            opacity: 0,
            y: reduceMotion ? 0 : -12,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
            y: reduceMotion ? 0 : -12,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.25,
          }}
          className={`mb-5 flex flex-col gap-3
            rounded-2xl border px-5 py-4 sm:flex-row
            sm:items-center sm:justify-between
            ${status.background} ${status.border}`}
        >
          {/* Connection information */}
          <div className="flex items-center gap-3">

            <div
              className={`flex h-10 w-10 shrink-0
                items-center justify-center rounded-xl
                ${status.background}`}
            >
              <Icon
                size={22}
                className={`${status.color} ${
                  isConnecting ? "animate-spin" : ""
                }`}
              />
            </div>

            <div>
              <h4 className={`text-sm font-bold ${status.color}`}>
                {status.title}
              </h4>

              <p className="mt-1 text-xs leading-5 text-secondary">
                {status.description}
              </p>

              {lastUpdated && (
                <p className="mt-1 text-xs text-muted">
                  Showing the last available score.
                </p>
              )}
            </div>

          </div>

          {/* Last available score timestamp */}
          {lastUpdated && updatedTime && (
            <div
              className="flex shrink-0 items-center
              gap-2 text-xs text-secondary"
            >
              <Clock size={15} />

              <span>Last updated {updatedTime}</span>
            </div>
          )}

        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default NetworkStatus;