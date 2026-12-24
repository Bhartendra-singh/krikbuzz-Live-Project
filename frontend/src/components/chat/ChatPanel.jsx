import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  MessageCircle,
  Send,
  LogIn,
  ShieldCheck,
  Loader2,
  Clock,
  WifiOff,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  getChatHistory,
  sendChatMessage,
} from "@/services/chatService";

import { getApiErrorMessage } from "@/services/api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Monitor browser internet connectivity
function subscribeToNetwork(callback) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);

  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

// Get current browser network status
function getNetworkStatus() {
  return navigator.onLine;
}

// Get user's initials for avatar
function getInitials(name) {
  return (name || "User")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

// Convert message time into readable format
function formatTime(date) {
  return new Date(date).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// Merge messages without duplicates
function mergeMessages(oldMessages, newMessages) {
  const uniqueMessages = new Map();

  [...oldMessages, ...newMessages].forEach((message) => {
    if (message?.id == null) return;

    uniqueMessages.set(String(message.id), message);
  });

  return Array.from(uniqueMessages.values())
    .sort((a, b) => {
      const timeDifference =
        new Date(a.createdAt) - new Date(b.createdAt);

      return (
        timeDifference ||
        String(a.id).localeCompare(String(b.id))
      );
    })
    .slice(-100);
}

function ChatPanel({
  matchId = DEFAULT_MATCH_ID,
  user,
  onLogin,
  liveMessages = [],
  isConnected = false,
}) {
  // Track browser connectivity
  const isOnline = useSyncExternalStore(
    subscribeToNetwork,
    getNetworkStatus
  );

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");

  const [retryCount, setRetryCount] = useState(0);

  const chatRef = useRef(null);
  const shouldScroll = useRef(true);
  const sendingRef = useRef(false);

  const maxLength = 500;

  // Fetch chat history only when online
  // Automatically reload after internet restoration
  useEffect(() => {
    let active = true;

    const fetchMessages = async () => {
      // Prevent API requests while offline
      if (!isOnline || !navigator.onLine) {
        return;
      }

      try {
        setLoading(true);
        setError("");

        const history = await getChatHistory(matchId);

        if (!active) return;

        setMessages((previous) =>
          mergeMessages(
            previous.filter(
              (message) => message.matchId === matchId
            ),
            Array.isArray(history) ? history : []
          )
        );
      } catch (error) {
        // Ignore stale requests and offline failures
        if (!active || !navigator.onLine) return;

        setError(getApiErrorMessage(error));
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    if (isOnline) {
      fetchMessages();
    }

    return () => {
      active = false;
    };
  }, [matchId, isOnline, retryCount]);

  // Combine REST API messages with WebSocket messages
  const allMessages = mergeMessages(
    messages.filter(
      (message) => message.matchId === matchId
    ),
    liveMessages.filter(
      (message) => message.matchId === matchId
    )
  );

  const latestMessageId =
    allMessages[allMessages.length - 1]?.id;

  // Display correct connection status
  const connectionLabel = !isOnline
    ? "Offline"
    : isConnected
      ? "Live"
      : "Connecting";

  const connectionColor = !isOnline
    ? "bg-red-500"
    : isConnected
      ? "bg-emerald-500"
      : "bg-yellow-500";

  // Scroll to the latest message
  useEffect(() => {
    const chatBox = chatRef.current;

    if (chatBox && shouldScroll.current) {
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  }, [latestMessageId]);

  // Avoid automatic scrolling while reading old messages
  const handleScroll = () => {
    const chatBox = chatRef.current;

    if (!chatBox) return;

    const distanceFromBottom =
      chatBox.scrollHeight -
      chatBox.scrollTop -
      chatBox.clientHeight;

    shouldScroll.current = distanceFromBottom < 80;
  };

  // Retry failed chat history request
  const handleRetry = () => {
    if (!isOnline || !navigator.onLine) return;

    setRetryCount((previous) => previous + 1);
  };

  // Rate limit countdown
  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown((previous) =>
        Math.max(0, previous - 1)
      );
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  // Send message to backend
  const handleSend = async (event) => {
    event.preventDefault();

    // Prevent message sending while offline
    if (!isOnline || !navigator.onLine) {
      toast.error("You are offline. Please reconnect.");
      return;
    }

    // Authentication required
    if (!user) {
      onLogin?.();
      return;
    }

    const messageText = text.trim();

    // Prevent empty and duplicate submissions
    if (
      !messageText ||
      sending ||
      sendingRef.current ||
      cooldown > 0
    ) {
      return;
    }

    try {
      sendingRef.current = true;
      setSending(true);

      const message = await sendChatMessage(
        messageText,
        matchId
      );

      shouldScroll.current = true;

      setMessages((previous) =>
        mergeMessages(previous, [message])
      );

      setText("");
    } catch (error) {
      const status = error.response?.status;

      // Connection lost during message submission
      if (!navigator.onLine) {
        toast.error(
          "Connection lost. Check chat before resending."
        );

        return;
      }

      // Handle rate limiting
      if (status === 429) {
        const retryAfter = Number(
          error.response?.headers?.["retry-after"]
        );

        setCooldown(
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.ceil(retryAfter)
            : 10
        );

        toast.error("Too many messages. Please wait.");
      }

      // Handle inappropriate messages
      else if (status === 422) {
        toast.error(
          "Please keep the conversation respectful."
        );
      }

      // Handle AI moderation provider failure
      else if (status === 503) {
        toast.error(
          "Chat moderation is temporarily unavailable."
        );
      }

      // Handle other API errors
      else {
        toast.error(getApiErrorMessage(error));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <section
      id="fan-chat"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* Chat header */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <MessageCircle
              size={23}
              className="text-brand"
            />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Fan Chat
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Join the conversation
            </p>
          </div>
        </div>

        {/* Connection status */}
        <div
          className="flex items-center gap-2"
          role="status"
        >
          <span
            className={`h-2 w-2 rounded-full ${connectionColor}`}
          />

          <span className="text-xs font-medium text-secondary">
            {connectionLabel}
          </span>
        </div>
      </div>

      {/* Offline information */}
      {!isOnline && (
        <div
          role="status"
          className="flex items-center gap-3
          border-b border-app bg-yellow-500/10
          px-5 py-3"
        >
          <WifiOff
            size={17}
            className="shrink-0 text-yellow-500"
          />

          <div>
            <p className="text-xs font-semibold text-main">
              You are offline
            </p>

            <p className="mt-1 text-xs text-secondary">
              Chat will resume automatically when you reconnect.
            </p>
          </div>
        </div>
      )}

      {/* Chat messages */}
      <div
        ref={chatRef}
        onScroll={handleScroll}
        role="log"
        aria-label="Fan chat messages"
        aria-live="polite"
        className="h-[380px] space-y-5 overflow-y-auto p-5"
      >
        {/* Loading state */}
        {isOnline &&
          loading &&
          allMessages.length === 0 && (
            <div className="space-y-6">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="flex gap-3"
                >
                  <div
                    className="skeleton h-9 w-9
                    shrink-0 rounded-full"
                  />

                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-24" />

                    <div className="skeleton h-10 w-4/5" />
                  </div>
                </div>
              ))}
            </div>
          )}

        {/* History error */}
        {isOnline && !loading && error && (
          <div
            role="alert"
            className="flex flex-col items-center
            gap-3 text-center"
          >
            <p className="text-sm text-[var(--danger)]">
              {error}
            </p>

            <button
              type="button"
              onClick={handleRetry}
              className="btn-secondary"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Offline empty state */}
        {!isOnline && allMessages.length === 0 && (
          <div
            className="flex h-full flex-col items-center
            justify-center text-center"
          >
            <div
              className="mb-4 flex h-16 w-16 items-center
              justify-center rounded-full bg-yellow-500/10"
            >
              <WifiOff
                size={30}
                className="text-yellow-500"
              />
            </div>

            <h4 className="font-semibold text-main">
              Chat is offline
            </h4>

            <p className="mt-2 text-sm text-muted">
              Connect to the internet to load messages.
            </p>
          </div>
        )}

        {/* Empty chat */}
        {isOnline &&
          !loading &&
          !error &&
          allMessages.length === 0 && (
            <div
              className="flex h-full flex-col items-center
              justify-center text-center"
            >
              <div
                className="mb-4 flex h-16 w-16 items-center
                justify-center rounded-full bg-brand-soft"
              >
                <MessageCircle
                  size={30}
                  className="text-brand"
                />
              </div>

              <h4 className="font-semibold text-main">
                No messages yet
              </h4>

              <p className="mt-2 text-sm text-muted">
                Be the first fan to start the conversation.
              </p>
            </div>
          )}

        {/* Individual messages */}
        {allMessages.map((message) => {
          const isOwnMessage =
            message.userId === user?.id;

          const isAdmin = message.role === "ADMIN";

          return (
            <div
              key={message.id}
              className={`flex items-start gap-3 ${
                isOwnMessage ? "flex-row-reverse" : ""
              }`}
            >
              {/* User avatar */}
              <div
                className={`flex h-9 w-9 shrink-0 items-center
                  justify-center rounded-full text-xs font-bold ${
                    isOwnMessage
                      ? "bg-[var(--primary)] text-[var(--primary-text)]"
                      : "bg-surface-secondary text-secondary"
                  }`}
              >
                {getInitials(message.name)}
              </div>

              {/* Message content */}
              <div className="min-w-0 max-w-[80%]">
                <div
                  className={`mb-1.5 flex flex-wrap items-center gap-2 ${
                    isOwnMessage ? "justify-end" : ""
                  }`}
                >
                  <span
                    className="break-anywhere text-xs
                    font-semibold text-main"
                  >
                    {isOwnMessage ? "You" : message.name}
                  </span>

                  {isAdmin && (
                    <span
                      className="rounded bg-brand-soft px-1.5
                      py-0.5 text-[10px] font-bold text-brand"
                    >
                      ADMIN
                    </span>
                  )}

                  <time
                    dateTime={message.createdAt}
                    className="text-[10px] text-muted"
                  >
                    {formatTime(message.createdAt)}
                  </time>
                </div>

                <div
                  className={`break-anywhere whitespace-pre-wrap
                    rounded-2xl px-4 py-3 text-sm leading-5 ${
                      isOwnMessage
                        ? "rounded-tr-sm bg-[var(--primary)] text-[var(--primary-text)]"
                        : "rounded-tl-sm bg-surface-secondary text-main"
                    }`}
                >
                  {message.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Chat input */}
      <div className="border-t border-app p-4">
        {user ? (
          <>
            {/* Rate limit warning */}
            {cooldown > 0 && (
              <div
                className="mb-3 flex items-center gap-2
                rounded-lg bg-yellow-500/10 p-3
                text-xs text-[var(--warning)]"
              >
                <Clock size={15} />

                Wait {cooldown}s before sending another message.
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={text}
                onChange={(event) =>
                  setText(event.target.value)
                }
                placeholder={
                  isOnline
                    ? "Write a message..."
                    : "You are offline"
                }
                aria-label="Chat message"
                maxLength={maxLength}
                disabled={!isOnline || sending}
                className="form-input min-w-0 flex-1
                disabled:cursor-not-allowed disabled:opacity-60"
              />

              <button
                type="submit"
                aria-label="Send message"
                disabled={
                  !isOnline ||
                  !text.trim() ||
                  sending ||
                  cooldown > 0
                }
                className="btn-primary h-12 w-12 shrink-0 p-0
                disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2
                    size={20}
                    className="animate-spin"
                  />
                ) : !isOnline ? (
                  <WifiOff size={20} />
                ) : (
                  <Send size={20} />
                )}
              </button>
            </form>

            {/* Moderation and character count */}
            <div
              className="mt-3 flex items-center justify-between
              text-xs text-muted"
            >
              <div className="flex items-center gap-1.5">
                <ShieldCheck
                  size={14}
                  className="text-brand"
                />

                AI moderated chat
              </div>

              <span
                className={
                  text.length >= 450
                    ? "text-[var(--warning)]"
                    : ""
                }
              >
                {text.length}/{maxLength}
              </span>
            </div>
          </>
        ) : (
          <div className="text-center">
            <p className="mb-3 text-sm text-muted">
              {isOnline
                ? "Sign in to join the fan conversation."
                : "Reconnect to join the fan conversation."}
            </p>

            <button
              type="button"
              onClick={onLogin}
              disabled={!isOnline}
              className="btn-primary w-full
              disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogIn size={18} />

              Sign In to Chat
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default ChatPanel;