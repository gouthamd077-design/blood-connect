"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { BloodConnectLogo } from "@/components/Logo";

function ForgotPasswordInner() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Enter a valid email address.");
        return;
      }
      setDone(true);
    } catch {
      setError("Could not reach the service right now. Try again shortly.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bc-card-elevated w-full max-w-[440px] bg-white p-7 sm:p-9">
      <h1 className="text-[26px] font-extrabold tracking-[-0.02em] text-[#19283E]">
        Reset your password
      </h1>
      <p className="mt-1.5 text-[15px] text-[#526074]">
        Enter the email address linked to your BloodConnect account.
      </p>

      {done ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#B6E0C9] bg-[#E6F5ED] p-4 text-[14px] text-[#115E36]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#18834B]" />
            <p>
              If an account exists, we&apos;ll send a reset link. Check your
              inbox and spam folder.
            </p>
          </div>
          <Link href="/login" className="bc-btn-primary w-full">
            Return to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="mb-1.5 block text-[14px] font-semibold text-[#19283E]"
            >
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="asha@example.com"
              className="bc-input"
            />
          </div>

          {error && (
            <p role="alert" className="text-[14px] font-medium text-[#BE2142]">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="bc-btn-primary w-full">
            {loading ? "Sending…" : "Send reset link"}
          </button>

          <p className="text-center text-[14px]">
            <Link
              href="/login"
              className="font-semibold text-[#526074] hover:text-[#19283E]"
            >
              ← Return to sign in
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F2] px-5 py-10">
      <div className="mb-6">
        <BloodConnectLogo href="/" />
      </div>
      <Suspense
        fallback={
          <div className="bc-card-elevated w-full max-w-[440px] bg-white p-8 text-center text-[#526074]">
            Loading…
          </div>
        }
      >
        <ForgotPasswordInner />
      </Suspense>
    </main>
  );
}
