import { useEffect, useRef, useState } from "react";

import {
  Sparkles,
  Send,
  Bot,
  UserRound,
  Mic,
  MicOff,
  Trash2,
  LogIn,
  Clock,
  MessageSquareText,
} from "lucide-react";

import toast from "react-hot-toast";

import { askMatchQuestion } from "@/services/aiService";
import { getApiErrorMessage } from "@/services/api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Suggested questions for users
const suggestedQuestions = [
  "What is the current score?",
  "Who is the top scorer?",
  "What is the current run rate?",
  "How many wickets have fallen?",
  "How many runs are needed to win?",
];

// Check browser voice recognition support
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function AskAI({ matchId = DEFAULT_MATCH_ID, user, onLogin }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);

  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const chatRef = useRef(null);
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  const maxLength = 300;

  // Scroll to the latest answer
  useEffect(() => {
    const chatBox = chatRef.current;

    if (chatBox) {
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  }, [messages, loading]);

  // Rate limit countdown
  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown((previous) => previous - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  // Stop microphone when component is removed
  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;

      if (recognition) {
        recognition.onend = null;
        recognition.onerror = null;
        recognition.onresult = null;
        recognition.abort();
      }
    };
  }, []);

  // Ask a question about the match
  const handleAsk = async (text) => {
    if (!user) {
      onLogin?.();
      return;
    }

    const cleanedQuestion = text.trim();

    if (!cleanedQuestion || loading || cooldown > 0) {
      return;
    }

    if (cleanedQuestion.length > maxLength) {
      toast.error("Question cannot exceed 300 characters.");
      return;
    }

    const userMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: cleanedQuestion,
    };

    setMessages((previous) => [...previous, userMessage]);

    setQuestion("");
    setLoading(true);

    try {
      const answer = await askMatchQuestion(
        cleanedQuestion,
        matchId
      );

      const aiMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: answer,
      };

      setMessages((previous) => [...previous, aiMessage]);

    } catch (error) {
      const status = error.response?.status;

      let errorMessage = getApiErrorMessage(error);

      if (status === 429) {
        const retryAfter = Number(
          error.response?.headers?.["retry-after"]
        );

        setCooldown(
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.ceil(retryAfter)
            : 10
        );

        errorMessage =
          "Too many questions. Please wait before trying again.";
      }

      if (status === 503) {
        errorMessage =
          "AI service is temporarily unavailable. Please try again.";
      }

      setMessages((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: errorMessage,
          isError: true,
        },
      ]);

    } finally {
      setLoading(false);
    }
  };

  // Submit question using the input field
  const handleSubmit = (event) => {
    event.preventDefault();

    handleAsk(question);
  };

  // Clear previous conversation
  const clearChat = () => {
    setMessages([]);
    setQuestion("");

    inputRef.current?.focus();
  };

  // Convert user's voice into text
  const handleVoiceInput = () => {
    if (!SpeechRecognition) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;

      setQuestion(transcript.slice(0, maxLength));

      inputRef.current?.focus();
    };

    recognition.onerror = (event) => {
      setListening(false);

      if (event.error === "not-allowed") {
        toast.error("Please allow microphone access.");
      } else if (event.error !== "aborted") {
        toast.error("Unable to recognize your voice. Try again.");
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      setListening(false);
      toast.error("Unable to start microphone.");
    }
  };

  return (
    <section
      id="ask-ai"
      className="app-card animate-fade-in overflow-hidden"
    >
      {/* AI assistant header */}
      <div
        className="flex items-center justify-between
        border-b border-app p-5"
      >
        <div className="flex items-center gap-3">

          <div
            className="flex h-11 w-11 items-center
            justify-center rounded-xl bg-brand-soft"
          >
            <Sparkles size={23} className="text-brand" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-main">
              Ask AI
            </h3>

            <p className="mt-0.5 text-xs text-muted">
              Your cricket assistant
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            onClick={clearChat}
            disabled={loading}
            className="icon-button"
            title="Clear conversation"
            aria-label="Clear conversation"
          >
            <Trash2 size={19} />
          </button>
        )}
      </div>

      {/* Welcome screen */}
      {messages.length === 0 && (
        <div className="p-5">

          <div
            className="relative overflow-hidden rounded-2xl
            border border-app bg-brand-soft p-5"
          >
            <div className="absolute -right-4 -top-4 opacity-10">
              <Sparkles size={110} className="text-brand" />
            </div>

            <div className="relative">
              <Bot size={32} className="mb-3 text-brand" />

              <h4 className="text-lg font-bold text-main">
                Got a cricket question?
              </h4>

              <p className="mt-2 text-sm leading-6 text-secondary">
                Ask about scores, wickets, player performance
                and match statistics.
              </p>
            </div>
          </div>

          {/* Suggested questions */}
          <div className="mt-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquareText
                size={16}
                className="text-muted"
              />

              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Try asking
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {suggestedQuestions.map((item) => (
                <button
                  key={item}
                  onClick={() => handleAsk(item)}
                  disabled={loading || cooldown > 0 || listening}
                  className="flex items-center justify-between
                  gap-3 rounded-xl border border-app
                  bg-surface-secondary px-4 py-3 text-left
                  text-sm text-secondary transition-colors
                  hover:border-[var(--primary)]
                  hover:text-brand"
                >
                  <span>{item}</span>

                  <Sparkles
                    size={15}
                    className="shrink-0 text-brand"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Conversation */}
      {messages.length > 0 && (
        <div
          ref={chatRef}
          role="log"
          aria-label="AI conversation"
          aria-live="polite"
          className="max-h-[420px] space-y-5 overflow-y-auto p-5"
        >
          {messages.map((message) => {
            const isUser = message.role === "user";

            return (
              <div
                key={message.id}
                className={`flex items-start gap-3 ${
                  isUser ? "flex-row-reverse" : ""
                }`}
              >
                {/* Avatar */}
                <div
                  className={`flex h-9 w-9 shrink-0 items-center
                    justify-center rounded-xl ${
                      isUser
                        ? "bg-surface-secondary text-secondary"
                        : "bg-brand-soft text-brand"
                    }`}
                >
                  {isUser ? (
                    <UserRound size={19} />
                  ) : (
                    <Bot size={21} />
                  )}
                </div>

                {/* Message */}
                <div className="min-w-0 max-w-[82%]">
                  <p
                    className={`mb-1.5 text-xs font-semibold
                      text-muted ${
                        isUser ? "text-right" : ""
                      }`}
                  >
                    {isUser ? "You" : "Krikbuzz AI"}
                  </p>

                  <div
                    className={`break-anywhere whitespace-pre-wrap
                      rounded-2xl px-4 py-3 text-sm leading-6 ${
                        message.isError
                          ? "bg-red-500/10 text-[var(--danger)]"
                          : isUser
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

          {/* AI typing indicator */}
          {loading && (
            <div className="flex items-center gap-3">

              <div
                className="flex h-9 w-9 items-center
                justify-center rounded-xl bg-brand-soft"
              >
                <Bot size={21} className="text-brand" />
              </div>

              <div
                role="status"
                className="flex items-center gap-2
                rounded-2xl rounded-tl-sm
                bg-surface-secondary px-4 py-4"
              >
                <span className="sr-only">
                  Preparing your answer
                </span>

                <span
                  className="h-2 w-2 animate-bounce
                  rounded-full bg-[var(--primary)]"
                />

                <span
                  className="h-2 w-2 animate-bounce
                  rounded-full bg-[var(--primary)]"
                  style={{ animationDelay: "150ms" }}
                />

                <span
                  className="h-2 w-2 animate-bounce
                  rounded-full bg-[var(--primary)]"
                  style={{ animationDelay: "300ms" }}
                />
              </div>

            </div>
          )}
        </div>
      )}

      {/* Question input */}
      <div className="border-t border-app p-4">

        {user ? (
          <>
            {cooldown > 0 && (
              <div
                className="mb-3 flex items-center gap-2
                rounded-lg bg-yellow-500/10 p-3
                text-xs text-[var(--warning)]"
              >
                <Clock size={15} />

                Try again in {cooldown} seconds.
              </div>
            )}

            {listening && (
              <div
                role="status"
                className="mb-3 flex items-center gap-2
                text-sm font-medium text-[var(--danger)]"
              >
                <span className="live-dot" />

                Listening...
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={question}
                onChange={(event) =>
                  setQuestion(event.target.value)
                }
                placeholder="Ask about the match..."
                aria-label="Ask a cricket question"
                maxLength={maxLength}
                disabled={loading}
                className="form-input min-w-0 flex-1"
              />

              {/* Voice input */}
              {SpeechRecognition && (
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  disabled={loading || cooldown > 0}
                  aria-label={
                    listening
                      ? "Stop voice input"
                      : "Start voice input"
                  }
                  className={`icon-button ${
                    listening
                      ? "bg-red-500/10 text-red-500"
                      : ""
                  }`}
                >
                  {listening ? (
                    <MicOff size={20} />
                  ) : (
                    <Mic size={20} />
                  )}
                </button>
              )}

              {/* Send question */}
              <button
                type="submit"
                disabled={
                  !question.trim() ||
                  loading ||
                  cooldown > 0 ||
                  listening
                }
                aria-label="Send question"
                className="btn-primary h-12 w-12 shrink-0 p-0"
              >
                <Send size={19} />
              </button>
            </form>

            <div
              className="mt-3 flex items-center
              justify-between gap-2 text-xs text-muted"
            >
              <span>Based on match data</span>

              <span
                className={
                  question.length >= 270
                    ? "text-[var(--warning)]"
                    : ""
                }
              >
                {question.length}/{maxLength}
              </span>
            </div>
          </>
        ) : (
          <div className="text-center">
            <p className="mb-3 text-sm text-muted">
              Sign in to ask questions about the match.
            </p>

            <button
              onClick={onLogin}
              className="btn-primary w-full"
            >
              <LogIn size={18} />
              Sign In to Ask AI
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default AskAI;