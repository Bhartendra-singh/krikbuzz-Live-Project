import { useState } from "react";

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Loader2,
  CircleAlert,
} from "lucide-react";

import toast from "react-hot-toast";

import { useAuth } from "@/hooks/useAuth";
import { getApiErrorMessage } from "@/services/api";

function LoginForm({ onSuccess, onSwitchToSignup }) {
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Validate login details
  const validateForm = () => {
    if (!email.trim() || !password) {
      return "Please enter your email and password.";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email.trim())) {
      return "Please enter a valid email address.";
    }

    return "";
  };

  // Handle user login
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (loading) return;

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const user = await login(email.trim(), password);

      toast.success(`Welcome back, ${user.name}!`);

      onSuccess?.();
    } catch (error) {
      setError(getApiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in">

      {/* Login heading */}
      <div className="mb-7 text-center">
        <h2
          className="text-2xl font-extrabold
          tracking-tight text-main sm:text-3xl"
        >
          Welcome back<span className="text-brand">.</span>
        </h2>

        <p className="mt-2 text-sm leading-6 text-muted">
          Sign in to predict overs, chat with fans
          and compete on the leaderboard.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5"
        noValidate
      >
        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl
            border border-red-500/20 bg-red-500/10
            px-4 py-3 text-sm text-[var(--danger)]"
          >
            <CircleAlert size={18} className="mt-0.5 shrink-0" />

            <span>{error}</span>
          </div>
        )}

        {/* Email input */}
        <div>
          <label
            htmlFor="login-email"
            className="mb-2 block text-sm font-medium text-main"
          >
            Email address
          </label>

          <div className="relative">
            <Mail
              size={19}
              className="pointer-events-none absolute
              left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              id="login-email"
              type="email"
              name="email"
              value={email}
              placeholder="name@example.com"
              autoComplete="email"
              maxLength={254}
              disabled={loading}
              required
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              className="form-input pl-12"
            />
          </div>
        </div>

        {/* Password input */}
        <div>
          <label
            htmlFor="login-password"
            className="mb-2 block text-sm font-medium text-main"
          >
            Password
          </label>

          <div className="relative">
            <Lock
              size={19}
              className="pointer-events-none absolute
              left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              name="password"
              value={password}
              placeholder="Enter your password"
              autoComplete="current-password"
              maxLength={128}
              disabled={loading}
              required
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              className="form-input pl-12 pr-14"
            />

            {/* Password visibility button */}
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="icon-button absolute right-1
              top-1/2 -translate-y-1/2"
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
              disabled={loading}
            >
              {showPassword ? (
                <EyeOff size={19} />
              ) : (
                <Eye size={19} />
              )}
            </button>
          </div>
        </div>

        {/* Login button */}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary w-full py-3.5"
        >
          {loading ? (
            <>
              <Loader2 size={19} className="animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              <LogIn size={19} />
              Sign In
            </>
          )}
        </button>
      </form>

      {/* Divider */}
      <div className="my-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-[var(--border)]" />

        <span className="text-xs font-medium text-muted">
          OR
        </span>

        <div className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {/* Switch to signup */}
      <p className="text-center text-sm text-secondary">
        Don't have an account?{" "}

        <button
          type="button"
          onClick={onSwitchToSignup}
          disabled={loading}
          className="font-semibold text-brand
          hover:underline underline-offset-4"
        >
          Create account
        </button>
      </p>

    </div>
  );
}

export default LoginForm;