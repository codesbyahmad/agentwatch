"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2, Lock, LogIn, Mail } from "lucide-react";
import ErrorBanner from "./ErrorBanner";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    const nextErrors = {};
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    if (!password) nextErrors.password = "Enter your password.";
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Enter your email and password to continue.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const rawError = data.error || "";
        if (response.status === 401 || /invalid email or password/i.test(rawError)) {
          setError("Incorrect email or password. Please try again.");
          return;
        }
        if (Array.isArray(data.details)) {
          const mapped = {};
          for (const detail of data.details) {
            if (detail?.path) mapped[detail.path] = detail.message;
          }
          setFieldErrors(mapped);
          setError("Check your email and password and try again.");
        } else {
          setError(rawError || "We could not sign you in. Please try again.");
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
        <label htmlFor="login-email" className="aw-label">
          Email
        </label>
        <div className="relative">
          <Mail
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="login-email"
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
        <label htmlFor="login-password" className="aw-label">
          Password
        </label>
        <div className="relative">
          <Lock
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--muted)" }}
          />
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className="aw-input pl-9 pr-10"
            placeholder="Enter your password"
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

      <button type="submit" disabled={loading} className="aw-btn aw-btn-primary w-full py-2.5">
        {loading ? <Loader2 size={16} className="aw-spin" /> : <LogIn size={16} />}
        {loading ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-center text-xs" style={{ color: "var(--muted)" }}>
        <Link href="/" className="aw-link">
          ← Back to home
        </Link>
      </p>
    </form>
  );
}
