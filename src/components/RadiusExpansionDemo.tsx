"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building2, Droplet, Play, RotateCcw, ShieldCheck, UserCheck } from "lucide-react";
import { RequestStatusTracker } from "./RequestStatusTracker";

const DEMO_STEPS = [
  {
    id: 0,
    radiusKm: 5,
    title: "Stage 1: Searching within 5 km",
    desc: "Hospital verifies the request. BloodConnect notifies suitable, available registered donors within 5 km of the hospital (sample illustration only).",
    activeIndex: 2,
    completedUpTo: 1,
    showDonorsUpTo: 2,
    donorAccepted: false,
    showBanks: false,
  },
  {
    id: 1,
    radiusKm: 10,
    title: "Stage 2: Expanding to 10 km",
    desc: "Insufficient responses within 5 km. Search radius automatically expands to 10 km to reach more compatible donors without sending duplicate alerts.",
    activeIndex: 3,
    completedUpTo: 2,
    showDonorsUpTo: 4,
    donorAccepted: false,
    showBanks: false,
  },
  {
    id: 2,
    radiusKm: 25,
    title: "Stage 3: Expanding to 25 km + Blood Banks",
    desc: "More donors required. The search widens to 25 km while nearby blood banks are displayed as immediate alternative options.",
    activeIndex: 3,
    completedUpTo: 2,
    showDonorsUpTo: 6,
    donorAccepted: false,
    showBanks: true,
  },
  {
    id: 3,
    radiusKm: 25,
    title: "Stage 4: Simulated Donor Accepted",
    desc: "A compatible donor accepts and shares contact privately with the hospital. Expansion pauses; final completion still requires hospital confirmation.",
    activeIndex: 5,
    completedUpTo: 4,
    showDonorsUpTo: 6,
    donorAccepted: true,
    showBanks: true,
  },
] as const;

const SIM_DONORS = [
  { x: 56, y: 42, km: "2.8 km" },
  { x: 43, y: 57, km: "3.9 km" },
  { x: 67, y: 34, km: "7.4 km" },
  { x: 31, y: 61, km: "8.6 km" },
  { x: 78, y: 66, km: "16.2 km" },
  { x: 22, y: 29, km: "21.4 km" },
];

export function RadiusExpansionDemo({
  realBanksPreview = [],
}: {
  realBanksPreview?: Array<{ id: string; name: string; district: string; state: string }>;
}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    timerRef.current = window.setInterval(() => {
      setStep((prev) => {
        if (prev >= DEMO_STEPS.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2300);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [playing]);

  function startDemo() {
    setStep(0);
    setPlaying(true);
  }

  function resetDemo() {
    setPlaying(false);
    setStep(0);
  }

  const current = DEMO_STEPS[step]!;

  return (
    <section
      id="radius-demo"
      className="bc-container py-12 md:py-16"
      aria-labelledby="radius-demo-heading"
    >
      <div className="overflow-hidden rounded-3xl border border-[#FECDD3] bg-white p-6 shadow-[0_18px_45px_-22px_rgba(23,32,51,0.16)] md:p-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#C8102E]">
              Signature Feature · Interactive Demonstration
            </span>
            <h2
              id="radius-demo-heading"
              className="mt-3 text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-[#172033] md:text-[36px]"
            >
              Expanding the Search. Increasing the Chances.
            </h2>
            <p className="mt-2 text-[15px] text-[#475569] md:text-[16px]">
              When nearby donors are unavailable, BloodConnect automatically expands
              the search area to reach more potential donors — without ever exposing
              real donor locations publicly.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={startDemo}
              className="bc-btn-primary"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {playing ? "Playing Sequence…" : "See How It Works"}
            </button>
            <button
              type="button"
              onClick={resetDemo}
              className="bc-btn-neutral"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* Status Tracker */}
        <div className="mt-6">
          <RequestStatusTracker
            activeIndex={current.activeIndex}
            completedUpTo={current.completedUpTo}
          />
        </div>

        <div className="mt-7 grid items-center gap-6 lg:grid-cols-[1.25fr_0.95fr]">
          {/* Large Radar Map Illustration */}
          <div className="relative overflow-hidden rounded-3xl border border-[#FECDD3] bg-[radial-gradient(circle_at_50%_50%,#FFFFFF_0%,#FFF1F2_60%,#FFE4E6_100%)] p-5 min-h-[340px] flex items-center justify-center">
            <span className="absolute left-4 top-4 z-10 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-[#8B0015] shadow-sm">
              Simulated Demo Map — No Real Donor Pins Exposed
            </span>

            <div className="relative h-[300px] w-full max-w-[380px]">
              {/* Rings */}
              <span
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed transition-all duration-700 ${
                  current.radiusKm >= 25
                    ? "h-[280px] w-[280px] border-[#C8102E]/60 bg-[#C8102E]/[0.05] opacity-100"
                    : "h-[230px] w-[230px] border-[#CBD5E1] opacity-40"
                }`}
              />
              <span
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all duration-700 ${
                  current.radiusKm >= 10
                    ? "h-[192px] w-[192px] border-[#C8102E]/65 bg-[#C8102E]/[0.07] opacity-100"
                    : "h-[160px] w-[160px] border-[#CBD5E1] opacity-45"
                }`}
              />
              <span className="absolute left-1/2 top-1/2 h-[108px] w-[108px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#C8102E] bg-[#C8102E]/10" />
              {!current.donorAccepted && (
                <span className="bc-radar-pulse pointer-events-none absolute left-1/2 top-1/2 h-[108px] w-[108px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#C8102E]" />
              )}

              {/* Ring text labels */}
              <span className="absolute left-1/2 top-[31%] -translate-x-1/2 rounded bg-white px-1.5 text-[10px] font-bold text-[#C8102E]">
                5 km
              </span>
              <span className="absolute left-1/2 top-[17%] -translate-x-1/2 rounded bg-white px-1.5 text-[10px] font-bold text-[#8B0015]">
                10 km
              </span>
              <span className="absolute left-1/2 top-[3%] -translate-x-1/2 rounded bg-white px-1.5 text-[10px] font-bold text-[#475569]">
                25 km
              </span>

              {/* Center Hospital */}
              <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C8102E] text-white shadow-lg ring-4 ring-white">
                  <Building2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <span className="mt-1 whitespace-nowrap rounded-full bg-[#172033] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Verified Hospital
                </span>
              </div>

              {/* Simulated Donor Markers */}
              {SIM_DONORS.map((d, idx) => {
                const visible = idx < current.showDonorsUpTo;
                const accepted = current.donorAccepted && idx === 4;
                return (
                  <div
                    key={d.km}
                    style={{ left: `${d.x}%`, top: `${d.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500 ${
                      visible ? "scale-100 opacity-100" : "scale-0 opacity-0"
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-md ${
                        accepted
                          ? "bg-[#16A34A] text-white ring-4 ring-[#16A34A]/25"
                          : "bg-[#8B0015] text-white"
                      }`}
                    >
                      {accepted ? (
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Droplet className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      )}
                    </div>
                    <span className="absolute left-1/2 top-8.5 -translate-x-1/2 whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[9px] font-bold text-[#172033] shadow-sm">
                      {accepted ? "Accepted" : d.km}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Stage Cards + Blood Bank Alternatives */}
          <div className="space-y-3">
            {DEMO_STEPS.map((s) => {
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStep(s.id);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#C8102E] bg-[#FFF1F2] shadow-sm"
                      : "border-[#E5E7EB] bg-[#F8FAFC] hover:border-[#C8102E]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold text-[#172033]">
                      {s.title}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-[#C8102E] text-white"
                          : "bg-white text-[#475569]"
                      }`}
                    >
                      {s.id === 3 ? "Done (Demo)" : `${s.radiusKm} km`}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-[#475569]">{s.desc}</p>
                </button>
              );
            })}

            {current.showBanks && (
              <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-2">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-[#15803D]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Alternative Blood Banks Shown Automatically
                </p>
                {realBanksPreview.length > 0 ? (
                  <ul className="space-y-1 text-[12px] text-[#172033]">
                    {realBanksPreview.slice(0, 3).map((b) => (
                      <li key={b.id}>
                        • <strong>{b.name}</strong> ({b.district}, {b.state})
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[12px] text-[#15803D]">
                    Nearby verified blood banks appear automatically from the live
                    BloodConnect directory when donor responses are insufficient.
                  </p>
                )}
                <Link
                  href="/find-blood"
                  className="inline-block text-[12px] font-bold text-[#C8102E] hover:underline"
                >
                  Open live expanding-radius search →
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
