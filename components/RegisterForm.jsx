"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail, User, UserPlus } from "lucide-react";
import ErrorBanner from "./ErrorBanner";

export default function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function validateClient() {
    const nextErrors = {};
    if (!name.trim()) {
      nextErrors.name = "Enter your full name.";
    } else if (name.trim().length < 2) {
      nextErrors.name = "Use at least 2 characters.";
    }
    if (!email.trim()) {
      nextErrors.email = "Enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Choose a password.";
    } else if (password.length < 8) {
      nextErrors.password = "Use at least 8 characters.";
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }
    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError("Check the highlighted fields and try again.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 409) {
          setError("Account already exists — try logging in.");
          return;
        }
        if (Array.isArray(data.details)) {
          const mapped = {};
          for (const detail of data.details) {
            if (detail?.path) mapped[detail.path] = detail.message;
          }
          setFieldErrors(mapped);
          setError("Check the highlighted fields and try again.");
        } else {
          setError(data.error || "We could not create your account. Please try again.");
        }
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

      <div>
        <label htmlFor="register-name" className="aw-label">
          Full name
        </label>
        <div className="relative">
          <User
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            className="aw-input pl-9"
            placeholder="Ada Lovelace"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
          />
        </div>
        {fieldErrors.name && (
          <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
            {fieldErrors.name}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="register-email" className="aw-label">
          Email
        </label>
        <div className="relative">
          <Mail
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            className="aw-input pl-9"
            placeholder="you@company.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
          />
        </div>
        {fieldErrors.email && (
          <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
            {fieldErrors.email}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="register-password" className="aw-label">
          Password{" "}
          <span style={{ color: "var(--muted)", fontWeight: 400 }}>
            (at least 8 characters)
          </span>
        </label>
        <div className="relative">
          <Lock
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="register-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            className="aw-input pl-9 pr-10"
            placeholder="Choose a password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5"
            style={{ color: "var(--muted)" }}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        {fieldErrors.password && (
          <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
            {fieldErrors.password}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="register-confirm" className="aw-label">
          Confirm password
        </label>
        <div className="relative">
          <Lock
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="register-confirm"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            className="aw-input pl-9"
            placeholder="Type your password again"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
          />
        </div>
        {fieldErrors.confirmPassword && (
          <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger)" }}>
            {fieldErrors.confirmPassword}
          </p>
        )}
      </div>

      <button type="submit" disabled={loading} className="aw-btn aw-btn-primary w-full py-2.5">
        {loading ? <Loader2 size={16} className="aw-spin" /> : <UserPlus size={16} />}
        {loading ? "Creating account…" : "Create account"}
      </button>

      <p className="text-center text-[0.72rem] leading-relaxed" style={{ color: "var(--muted)" }}>
        Passwords are stored securely — we never keep plain text.
      </p>
    </form>
  );
}
