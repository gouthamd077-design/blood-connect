"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight } from "lucide-react";

const SESSION_KEY = "bc_intro_seen_v1";

export function IntroAnimation() {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") {
        return;
      }
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      return;
    }

    const showTimer = window.setTimeout(() => setVisible(true), 0);
    const exitTimer = window.setTimeout(() => setExiting(true), 3450);
    const hideTimer = window.setTimeout(() => setVisible(false), 3950);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  function skipIntro() {
    setExiting(true);
    window.setTimeout(() => setVisible(false), 260);
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="BloodConnect introduction animation"
      aria-modal="false"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#FFFFFF_0%,#FFF1F2_62%,#FFE4E6_100%)] px-6 ${
        exiting ? "bc-intro-exit pointer-events-none" : ""
      }`}
    >
      {/* Never delay emergency blood requests */}
      <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-3">
        <Link
          href="/dashboard/patient"
          onClick={skipIntro}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#C8102E]/25 bg-white/90 px-3.5 py-2 text-[12px] font-bold text-[#8B0015] shadow-sm backdrop-blur hover:bg-white"
        >
          <AlertCircle className="h-3.5 w-3.5 text-[#C8102E]" aria-hidden="true" />
          Emergency? Request Blood
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={skipIntro}
          className="rounded-full border border-[#CBD5E1] bg-white/95 px-4 py-2 text-[13px] font-semibold text-[#172033] shadow-sm transition-colors hover:bg-white cursor-pointer"
        >
          Skip Intro
        </button>
      </div>

      {/* Central SVG Choreography */}
      <div className="relative flex w-full max-w-[440px] flex-col items-center">
        <div className="relative h-[220px] w-full max-w-[360px]">
          {/* Ripples (1–2s): expanding donor radius rings */}
          <div className="pointer-events-none absolute left-1/2 top-[138px] -translate-x-1/2 -translate-y-1/2">
            <span className="bc-ripple-1 block h-28 w-28 rounded-full border-2 border-[#C8102E]/60" />
          </div>
          <div className="pointer-events-none absolute left-1/2 top-[138px] -translate-x-1/2 -translate-y-1/2">
            <span className="bc-ripple-2 block h-44 w-44 rounded-full border-2 border-[#C8102E]/40" />
          </div>
          <div className="pointer-events-none absolute left-1/2 top-[138px] -translate-x-1/2 -translate-y-1/2">
            <span className="bc-ripple-3 block h-60 w-60 rounded-full border border-[#C8102E]/25" />
          </div>

          {/* Nearby donor location markers appearing on ripple */}
          {[
            { top: "52%", left: "26%", delay: "1.15s" },
            { top: "38%", left: "72%", delay: "1.28s" },
            { top: "74%", left: "74%", delay: "1.4s" },
            { top: "72%", left: "24%", delay: "1.5s" },
          ].map((pin, i) => (
            <span
              key={i}
              style={{
                top: pin.top,
                left: pin.left,
                opacity: 0,
                animation: `bcPinPop 0.45s cubic-bezier(0.16, 1, 0.3, 1) ${pin.delay} forwards`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#C8102E] ring-4 ring-[#C8102E]/20"
            />
          ))}

          {/* Falling glossy blood droplet (0–1s) */}
          <svg
            viewBox="0 0 80 100"
            className="bc-drop-fall absolute left-1/2 top-[88px] h-[74px] w-[58px] -translate-x-1/2"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="bcDropGrad" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FF5C75" />
                <stop offset="48%" stopColor="#C8102E" />
                <stop offset="100%" stopColor="#7A0013" />
              </radialGradient>
            </defs>
            <path
              d="M40 6 C40 6 10 43 10 64 C10 81 23 94 40 94 C57 94 70 81 70 64 C70 43 40 6 40 6 Z"
              fill="url(#bcDropGrad)"
            />
            <ellipse
              cx="29"
              cy="54"
              rx="6"
              ry="13"
              transform="rotate(-18 29 54)"
              fill="#FFFFFF"
              opacity="0.45"
            />
          </svg>

          {/* Heart + extending ECG line (2–3s) */}
          <div className="bc-heart-reveal absolute left-1/2 top-[118px] flex w-full -translate-x-1/2 -translate-y-1/2 items-center justify-center">
            <svg
              viewBox="0 0 360 90"
              className="h-[90px] w-full max-w-[360px]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="bcHeartGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#E11D48" />
                  <stop offset="100%" stopColor="#8B0015" />
                </linearGradient>
              </defs>
              <path
                d="M180 76 C178 74 142 52 142 30 C142 17 152 8 164 8 C172 8 177 12 180 18 C183 12 188 8 196 8 C208 8 218 17 218 30 C218 52 182 74 180 76 Z"
                fill="url(#bcHeartGrad)"
              />
              <path
                className="bc-ecg-draw"
                d="M18 44 H146 L156 44 L164 26 L174 58 L184 18 L194 48 L202 44 H342"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                className="bc-ecg-draw"
                d="M18 44 H142 M218 44 H342"
                fill="none"
                stroke="#C8102E"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.5"
              />
            </svg>
          </div>
        </div>

        {/* Brand reveal (2.4–3.4s) */}
        <div
          style={{
            opacity: 0,
            animation: "bcFadeIn 0.55s ease-out 2.35s forwards",
          }}
          className="text-center"
        >
          <p className="text-[36px] font-extrabold tracking-[-0.03em] text-[#172033]">
            Blood<span className="text-[#C8102E]">Connect</span>
          </p>
        </div>

        {/* Tagline (2.9–3.8s) */}
        <p
          style={{
            opacity: 0,
            animation: "bcFadeIn 0.55s ease-out 2.75s forwards",
          }}
          className="mt-2 text-center text-[15px] font-semibold tracking-[0.01em] text-[#8B0015]"
        >
          One Drop. One Connection. One Life Saved.
        </p>
      </div>
    </div>
  );
}
