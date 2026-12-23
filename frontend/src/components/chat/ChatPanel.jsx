import { useEffect, useRef, useState } from "react";

import {
  MessageCircle,
  Send,
  LogIn,
  ShieldCheck,
  Loader2,
  Clock,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  getChatHistory,
  sendChatMessage,
} from "@/services/chatService";

import { getApiErrorMessage } from "@/services/api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Get user's initials for avatar
function getInitials(name) {
  return name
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
    uniqueMessages.set(message.id, message);
  });

  return Array.from(uniqueMessages.values())
    .sort((a, b) => {
      const timeDifference =
        new Date(a.createdAt) - new Date(b.createdAt);

      return timeDifference || a.id.localeCompare(b.id);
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
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");

  const chatRef = useRef(null);
  const shouldScroll = useRef(true);

  const maxLength = 500;

  // Fetch previous chat messages
  useEffect(() => {
    let active = true;

    const fetchMessages = async () => {
      try {
        setLoading(true);
        setError("");

        const history = await getChatHistory(matchId);

        if (active) {
          setMessages((previous) =>
            mergeMessages(previous, history)
          );
        }
      } catch (error) {
        if (active) {
          setError(getApiErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchMessages();

    return () => {
      active = false;
    };
  }, [matchId]);

  // Combine REST API messages with WebSocket messages
  const allMessages = mergeMessages(
    messages.filter((message) => message.matchId === matchId),
    liveMessages.filter((message) => message.matchId === matchId)
  );

  const latestMessageId =
    allMessages[allMessages.length - 1]?.id;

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

  // Rate limit countdown
  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown((previous) => previous - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  // Send message to backend
  const handleSend = async (event) => {
    event.preventDefault();

    if (!user) {
      onLogin?.();
      return;
    }

    const messageText = text.trim();

    if (!messageText || sending || cooldown > 0) {
      return;
    }

    try {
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
      } else if (status === 422) {
        toast.error(
          "Please keep the conversation respectful."
        );
      } else if (status === 503) {
        toast.error(
          "Chat moderation is temporarily unavailable."
        );
      } else {
        toast.error(getApiErrorMessage(error));
      }
    } finally {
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
            <MessageCircle size={23} className="text-brand" />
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
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isConnected
                ? "bg-emerald-500"
                : "bg-yellow-500"
            }`}
          />

          <span className="text-xs font-medium text-secondary">
            {isConnected ? "Live" : "Connecting"}
          </span>
        </div>
      </div>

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
        {loading && allMessages.length === 0 && (
          <div className="space-y-6">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="flex gap-3">

                <div className="skeleton h-9 w-9 shrink-0 rounded-full" />

                <div className="flex-1 space-y-2">
                  <div className="skeleton h-3 w-24" />
                  <div className="skeleton h-10 w-4/5" />
                </div>

              </div>
            ))}
          </div>
        )}

        {/* History error */}
        {error && (
          <p
            role="alert"
            className="text-center text-sm text-[var(--danger)]"
          >
            {error}
          </p>
        )}

        {/* Empty chat */}
        {!loading && !error && allMessages.length === 0 && (
          <div
            className="flex h-full flex-col items-center
            justify-center text-center"
          >
            <div
              className="mb-4 flex h-16 w-16 items-center
              justify-center rounded-full bg-brand-soft"
            >
              <MessageCircle size={30} className="text-brand" />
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
          const isOwnMessage = message.userId === user?.id;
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
                  <span className="break-anywhere text-xs font-semibold text-main">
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
                onChange={(event) => setText(event.target.value)}
                placeholder="Write a message..."
                aria-label="Chat message"
                maxLength={maxLength}
                disabled={sending}
                className="form-input min-w-0 flex-1"
              />

              <button
                type="submit"
                aria-label="Send message"
                disabled={!text.trim() || sending || cooldown > 0}
                className="btn-primary h-12 w-12 shrink-0 p-0"
              >
                {sending ? (
                  <Loader2 size={20} className="animate-spin" />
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
                <ShieldCheck size={14} className="text-brand" />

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
              Sign in to join the fan conversation.
            </p>

            <button
              onClick={onLogin}
              className="btn-primary w-full"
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