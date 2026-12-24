import { useEffect, useRef, useState } from "react";

import {
  Bell,
  BellOff,
  X,
  Loader2,
  ShieldCheck,
  CircleAlert,
  LogIn,
  CheckCircle2,
} from "lucide-react";

import { motion } from "motion/react";

import toast from "react-hot-toast";

import { useAuth } from "@/hooks/useAuth";

import {
  enableNotifications,
  disableNotifications,
  getNotificationPermission,
  hasBrowserSubscription,
} from "@/services/notificationService";

import { getApiErrorMessage } from "@/services/api";

function NotificationSettings({
  isOpen,
  onClose,
  onLogin,
}) {
  const { user } = useAuth();

  const dialogRef = useRef(null);

  const [permission, setPermission] = useState("default");

  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  // Open modal and check notification settings
  useEffect(() => {
    if (!isOpen) return;

    let active = true;

    const dialog = dialogRef.current;

    const previousOverflow = document.body.style.overflow;

    dialog.showModal();

    document.body.style.overflow = "hidden";

    const checkNotifications = async () => {
      try {
        setLoading(true);
        setError("");

        const currentPermission = getNotificationPermission();

        const hasSubscription =
          await hasBrowserSubscription();

        if (active) {
          setPermission(currentPermission);

          setSubscribed(
            currentPermission === "granted" &&
            hasSubscription
          );
        }
      } catch {
        if (active) {
          setError("Unable to check notification settings.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    checkNotifications();

    return () => {
      active = false;

      dialog.close();

      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, user?.id]);

  // Enable or disable wicket notifications
  const handleToggle = async () => {
    if (!user || updating) return;

    try {
      setUpdating(true);
      setError("");

      if (subscribed) {
        await disableNotifications();

        setSubscribed(false);

        toast.success("Wicket notifications disabled.");
      } else {
        await enableNotifications();

        setSubscribed(true);

        toast.success("Wicket notifications enabled!");
      }
    } catch (error) {
      const message = error.response
        ? getApiErrorMessage(error)
        : error.message;

      setError(
        message || "Unable to update notification settings."
      );
    } finally {
      setPermission(getNotificationPermission());
      setUpdating(false);
    }
  };

  // Open login modal
  const handleLogin = () => {
    onClose();
    onLogin?.();
  };

  // Close modal when clicking outside
  const handleOutsideClick = (event) => {
    if (event.target === event.currentTarget && !updating) {
      onClose();
    }
  };

  const isBlocked = permission === "denied";

  const isUnsupported = permission === "unsupported";

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="notification-title"
      onCancel={(event) => {
        event.preventDefault();

        if (!updating) {
          onClose();
        }
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none
      w-full max-w-none overflow-hidden bg-transparent
      p-0 text-main backdrop:bg-transparent"
    >
      {/* Background overlay */}
      <div
        onClick={handleOutsideClick}
        className="flex h-full items-center justify-center
        bg-black/65 p-4 backdrop-blur-md"
      >
        {/* Notification settings modal */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="relative max-h-[90dvh] w-full
          max-w-md overflow-y-auto rounded-3xl
          border border-app bg-surface shadow-2xl"
        >
          {/* Decorative top border */}
          <div
            className="h-1 bg-gradient-to-r
            from-transparent via-[var(--primary)]
            to-transparent"
          />

          {/* Header */}
          <div
            className="flex items-center justify-between
            border-b border-app p-5"
          >
            <div className="flex items-center gap-3">

              <div
                className="flex h-11 w-11 items-center
                justify-center rounded-xl bg-brand-soft"
              >
                <Bell size={23} className="text-brand" />
              </div>

              <div>
                <h2
                  id="notification-title"
                  className="text-lg font-bold text-main"
                >
                  Notifications
                </h2>

                <p className="mt-0.5 text-xs text-muted">
                  Manage your match alerts
                </p>
              </div>

            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={updating}
              aria-label="Close notification settings"
              className="icon-button"
            >
              <X size={21} />
            </button>
          </div>

          {/* Loading state */}
          {loading ? (
            <div
              className="flex flex-col items-center
              justify-center gap-3 py-14"
            >
              <Loader2
                size={32}
                className="animate-spin text-brand"
              />

              <p className="text-sm text-muted">
                Checking notification settings...
              </p>
            </div>
          ) : (
            <div className="space-y-5 p-5 sm:p-6">

              {/* Notification introduction */}
              <div
                className="rounded-2xl border border-app
                bg-brand-soft p-5 text-center"
              >
                <div
                  className="mx-auto mb-4 flex h-16 w-16
                  items-center justify-center rounded-full
                  bg-[var(--primary)] text-[var(--primary-text)]"
                >
                  {subscribed ? (
                    <Bell size={30} />
                  ) : (
                    <BellOff size={30} />
                  )}
                </div>

                <h3 className="text-lg font-bold text-main">
                  Never miss a wicket
                </h3>

                <p className="mt-2 text-sm leading-6 text-secondary">
                  Get notified when a wicket falls,
                  even when you are away from the match page.
                </p>
              </div>

              {/* Error message */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl
                  border border-red-500/20 bg-red-500/10
                  p-4 text-sm text-[var(--danger)]"
                >
                  <CircleAlert
                    size={19}
                    className="shrink-0"
                  />

                  <span>{error}</span>
                </div>
              )}

              {/* Unsupported browser */}
              {isUnsupported ? (
                <div
                  className="rounded-xl border border-app
                  bg-surface-secondary p-4"
                >
                  <h4 className="font-semibold text-main">
                    Notifications unavailable
                  </h4>

                  <p className="mt-2 text-sm text-muted">
                    This browser or connection does not
                    support push notifications.
                  </p>
                </div>
              ) : !user ? (
                // Login required
                <div className="text-center">
                  <p className="mb-4 text-sm text-secondary">
                    Sign in to enable wicket notifications.
                  </p>

                  <button
                    type="button"
                    onClick={handleLogin}
                    className="btn-primary w-full"
                  >
                    <LogIn size={18} />

                    Sign In to Enable
                  </button>
                </div>
              ) : isBlocked ? (
                // Browser permission blocked
                <div
                  className="rounded-xl border
                  border-yellow-500/20 bg-yellow-500/10 p-4"
                >
                  <div className="flex items-center gap-2">
                    <CircleAlert
                      size={20}
                      className="text-[var(--warning)]"
                    />

                    <h4 className="font-semibold text-main">
                      Notifications blocked
                    </h4>
                  </div>

                  <p className="mt-3 text-sm text-secondary">
                    Allow notifications in your browser
                    settings to receive wicket alerts.
                  </p>

                  <ol
                    className="mt-3 list-inside list-decimal
                    space-y-2 text-sm text-secondary"
                  >
                    <li>Open site settings in your browser.</li>
                    <li>Find the Notifications permission.</li>
                    <li>Change the permission to Allow.</li>
                    <li>Refresh this page.</li>
                  </ol>
                </div>
              ) : (
                <>
                  {/* Wicket notification toggle */}
                  <div
                    className="flex items-center justify-between
                    gap-4 rounded-xl border border-app
                    bg-surface-secondary p-4"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-main">
                        Wicket Alerts
                      </h4>

                      <p className="mt-1 text-xs text-muted">
                        Receive a notification for every wicket.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-label="Wicket alerts"
                      aria-checked={subscribed}
                      disabled={updating}
                      onClick={handleToggle}
                      className={`relative flex h-7 w-13
                        shrink-0 items-center rounded-full
                        p-1 transition-colors duration-300 ${
                          subscribed
                            ? "bg-[var(--primary)]"
                            : "bg-slate-500"
                        }`}
                    >
                      <motion.div
                        animate={{
                          x: subscribed ? 24 : 0,
                        }}
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                        }}
                        className="flex h-5 w-5 items-center
                        justify-center rounded-full
                        bg-white shadow-md"
                      >
                        {updating && (
                          <Loader2
                            size={13}
                            className="animate-spin text-slate-700"
                          />
                        )}
                      </motion.div>
                    </button>
                  </div>

                  {/* Notification status */}
                  <div className="flex items-center gap-2">
                    {subscribed ? (
                      <>
                        <CheckCircle2
                          size={17}
                          className="text-[var(--success)]"
                        />

                        <span className="text-sm text-[var(--success)]">
                          Browser notifications enabled
                        </span>
                      </>
                    ) : (
                      <>
                        <BellOff
                          size={17}
                          className="text-muted"
                        />

                        <span className="text-sm text-muted">
                          Notifications are turned off
                        </span>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* Notification preview */}
              <div>
                <p
                  className="mb-3 text-xs font-semibold
                  uppercase tracking-wider text-muted"
                >
                  Notification Preview
                </p>

                <div
                  className="rounded-2xl border border-app
                  bg-surface-secondary p-4"
                >
                  <div className="flex items-center justify-between">

                    <div className="flex items-center gap-2">
                      <Bell size={16} className="text-brand" />

                      <span className="text-xs font-bold text-main">
                        Krikbuzz Live
                      </span>
                    </div>

                    <span className="text-xs text-muted">
                      Now
                    </span>
                  </div>

                  <h4 className="mt-3 text-sm font-bold text-main">
                    🏏 WICKET!
                  </h4>

                  <p className="mt-1 text-sm text-secondary">
                    A. Rana is OUT! India 45/3 after 3.2 overs.
                  </p>
                </div>
              </div>

              {/* Privacy information */}
              <div className="flex items-start gap-2">
                <ShieldCheck
                  size={17}
                  className="shrink-0 text-brand"
                />

                <p className="text-xs leading-5 text-muted">
                  You can turn off notifications at any time
                  from this menu.
                </p>
              </div>

            </div>
          )}
        </motion.div>
      </div>
    </dialog>
  );
}

export default NotificationSettings;