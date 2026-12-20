"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { signInWithGoogleForIdToken } from "@/lib/firebase/client";

export function LoginForm({
  googleEnabled = false,
  nextPath = "",
}: {
  googleEnabled?: boolean;
  nextPath?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineError, setOfflineError] = useState(false);

  const errorRef = useRef<HTMLDivElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  function focusError() {
    requestAnimationFrame(() => {
      errorRef.current?.focus();
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);
    setOfflineError(false);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, next: nextPath || undefined }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok) {
        if (res.status === 401) {
          // Keep email, clear password, focus inline error
          setPassword("");
        }
        setError(data.error ?? "Check your email or password and try again.");
        focusError();
        return;
      }

      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      // Offline or timed out: preserve entered values in memory so user can retry
      setOfflineError(true);
      setError(
        "The sign-in service could not be reached. Check your connection and try again — your entries are still here."
      );
      focusError();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const idToken = await signInWithGoogleForIdToken();
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const data = (await res.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Google sign-in could not be completed.");
        focusError();
        return;
      }
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Google sign-in could not be completed."
      );
      focusError();
    } finally {
      setSubmitting(false);
    }
  }

  const forgotHref = email.trim()
    ? `/forgot-password?email=${encodeURIComponent(email.trim())}`
    : "/forgot-password";

  return (
    <div className="w-full max-w-[400px] mx-auto">
      <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#19283E]">
        Welcome back
      </h1>
      <p className="mt-1 text-[15px] text-[#526074]">
        Sign in to your BloodConnect account.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
          >
            Email address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="asha@example.com"
            className="bc-input"
            aria-invalid={Boolean(error && !offlineError)}
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
          >
            Password
          </label>
          <div className="relative">
            <input
              ref={passwordInputRef}
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="bc-input pr-[68px]"
              aria-invalid={Boolean(error && !offlineError)}
              aria-describedby={error ? "login-error-msg" : undefined}
            />
            <button
              type="button"
              onMouseDown={(e) => {
                // Keep keyboard focus inside the password field when toggling
                e.preventDefault();
              }}
              onClick={() => {
                setShowPassword((prev) => !prev);
                passwordInputRef.current?.focus();
              }}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-[#526074] hover:bg-[#F7F5F2] hover:text-[#19283E]"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {error && (
          <div
            ref={errorRef}
            id="login-error-msg"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
            className="flex items-start gap-2 rounded-xl border border-[#E5B8C0] bg-[#FCF6F5] px-3.5 py-2.5 text-[14px] font-medium text-[#751D29] focus:outline-none focus:ring-2 focus:ring-[#BE2142]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <Link
            href={forgotHref}
            className="text-[14px] font-semibold text-[#BE2142] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="bc-btn-primary w-full"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>

        {googleEnabled && (
          <>
            <div className="relative flex items-center py-1">
              <div className="grow border-t border-[#E5E0D8]" />
              <span className="mx-3 shrink text-[13px] text-[#526074]">or</span>
              <div className="grow border-t border-[#E5E0D8]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              className="bc-btn-neutral w-full"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        <p className="pt-2 text-center text-[14px] text-[#526074]">
          New here?{" "}
          <Link
            href="/register"
            className="font-semibold text-[#BE2142] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </form>
    </div>
  );
}
