import { useState } from "react";

import {
  UserRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  UserPlus,
  Loader2,
  CircleAlert,
  CheckCircle2,
} from "lucide-react";

import toast from "react-hot-toast";

import { useAuth } from "@/hooks/useAuth";
import { getApiErrorMessage } from "@/services/api";

// Estimate password strength
function getPasswordStrength(password) {
  if (!password) return null;

  let score = 0;

  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  if (password.length < 8 || score <= 2) {
    return {
      label: "Weak",
      width: "33%",
      color: "bg-red-500",
    };
  }

  if (score <= 3) {
    return {
      label: "Medium",
      width: "66%",
      color: "bg-yellow-500",
    };
  }

  return {
    label: "Strong",
    width: "100%",
    color: "bg-emerald-500",
  };
}

function SignupForm({ onSuccess, onSwitchToLogin }) {
  const { signup } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const passwordStrength = getPasswordStrength(password);

  const passwordsMatch =
    confirmPassword !== "" && password === confirmPassword;

  // Validate registration details
  const validateForm = () => {
    if (!name.trim()) {
      return "Please enter your full name.";
    }

    if (!email.trim()) {
      return "Please enter your email address.";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email.trim())) {
      return "Please enter a valid email address.";
    }

    if (password.length < 8 || password.length > 128) {
      return "Password must contain 8 to 128 characters.";
    }

    if (!confirmPassword) {
      return "Please confirm your password.";
    }

    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }

    return "";
  };

  // Register a new user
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

      const user = await signup(
        name.trim(),
        email.trim(),
        password
      );

      toast.success(`Welcome to Krikbuzz Live, ${user.name}!`);

      onSuccess?.();

    } catch (error) {
      setError(getApiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in">

      {/* Signup heading */}
      <div className="mb-6 text-center">
        <h2
          className="text-2xl font-extrabold
          tracking-tight text-main sm:text-3xl"
        >
          Create account<span className="text-brand">.</span>
        </h2>

        <p className="mt-2 text-sm leading-6 text-muted">
          Join the cricket community and put your
          predictions to the test.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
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
            <CircleAlert
              size={18}
              className="mt-0.5 shrink-0"
            />

            <span>{error}</span>
          </div>
        )}

        {/* Full name */}
        <div>
          <label
            htmlFor="signup-name"
            className="mb-2 block text-sm font-medium text-main"
          >
            Full name
          </label>

          <div className="relative">
            <UserRound
              size={19}
              className="pointer-events-none absolute
              left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              id="signup-name"
              type="text"
              name="name"
              value={name}
              placeholder="Enter your full name"
              autoComplete="name"
              required
              disabled={loading}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              className="form-input pl-12"
            />
          </div>
        </div>

        {/* Email address */}
        <div>
          <label
            htmlFor="signup-email"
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
              id="signup-email"
              type="email"
              name="email"
              value={email}
              placeholder="name@example.com"
              autoComplete="email"
              maxLength={254}
              required
              disabled={loading}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              className="form-input pl-12"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="signup-password"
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
              id="signup-password"
              type={showPassword ? "text" : "password"}
              name="password"
              value={password}
              placeholder="Create a password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              disabled={loading}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              className="form-input pl-12 pr-14"
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              disabled={loading}
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
              className="icon-button absolute right-1
              top-1/2 -translate-y-1/2"
            >
              {showPassword ? (
                <EyeOff size={19} />
              ) : (
                <Eye size={19} />
              )}
            </button>
          </div>

          {/* Password strength indicator */}
          {passwordStrength && (
            <div className="mt-3">

              <div
                className="h-1.5 w-full overflow-hidden
                rounded-full bg-surface-secondary"
              >
                <div
                  className={`h-full rounded-full transition-all
                    duration-300 ${passwordStrength.color}`}
                  style={{ width: passwordStrength.width }}
                />
              </div>

              <div
                className="mt-2 flex items-center
                justify-between text-xs text-muted"
              >
                <span>Minimum 8 characters</span>

                <span className="font-semibold">
                  {passwordStrength.label}
                </span>
              </div>

            </div>
          )}
        </div>

        {/* Confirm password */}
        <div>
          <label
            htmlFor="confirm-password"
            className="mb-2 block text-sm font-medium text-main"
          >
            Confirm password
          </label>

          <div className="relative">
            <Lock
              size={19}
              className="pointer-events-none absolute
              left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              id="confirm-password"
              type={showConfirmPassword ? "text" : "password"}
              name="confirmPassword"
              value={confirmPassword}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              maxLength={128}
              required
              disabled={loading}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setError("");
              }}
              className="form-input pl-12 pr-14"
            />

            <button
              type="button"
              onClick={() =>
                setShowConfirmPassword(!showConfirmPassword)
              }
              disabled={loading}
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              className="icon-button absolute right-1
              top-1/2 -translate-y-1/2"
            >
              {showConfirmPassword ? (
                <EyeOff size={19} />
              ) : (
                <Eye size={19} />
              )}
            </button>
          </div>

          {/* Password matching status */}
          {confirmPassword && (
            <div
              className="mt-2 flex items-center gap-1.5 text-xs"
              aria-live="polite"
            >
              {passwordsMatch ? (
                <>
                  <CheckCircle2
                    size={15}
                    className="text-[var(--success)]"
                  />

                  <span className="text-[var(--success)]">
                    Passwords match
                  </span>
                </>
              ) : (
                <>
                  <CircleAlert
                    size={15}
                    className="text-[var(--danger)]"
                  />

                  <span className="text-[var(--danger)]">
                    Passwords do not match
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Signup button */}
        <button
          type="submit"
          disabled={loading}
          className="btn-primary mt-2 w-full py-3.5"
        >
          {loading ? (
            <>
              <Loader2 size={19} className="animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              <UserPlus size={19} />
              Create Account
            </>
          )}
        </button>
      </form>

      {/* Divider */}
      <div className="my-5 flex items-center gap-4">
        <div className="h-px flex-1 bg-[var(--border)]" />

        <span className="text-xs font-medium text-muted">
          OR
        </span>

        <div className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {/* Switch to login */}
      <p className="text-center text-sm text-secondary">
        Already have an account?{" "}

        <button
          type="button"
          onClick={onSwitchToLogin}
          disabled={loading}
          className="font-semibold text-brand
          hover:underline underline-offset-4"
        >
          Sign In
        </button>
      </p>

    </div>
  );
}

export default SignupForm;