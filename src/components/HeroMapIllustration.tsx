"use client";

import { useEffect, useState } from "react";
import { Building2, CheckCircle2, Droplet, Radio, UserCheck } from "lucide-react";

const STAGES = [
  { km: 5, label: "5 KM — Initial Hospital Radius", activePins: [0, 1] },
  { km: 10, label: "10 KM — Expanding Search", activePins: [0, 1, 2, 3] },
  { km: 25, label: "25 KM — Extended Donor Network", activePins: [0, 1, 2, 3, 4, 5] },
] as const;

const PINS = [
  { x: 58, y: 40, name: "Donor A (O−)" },
  { x: 42, y: 58, name: "Donor B (O+)" },
  { x: 70, y: 63, name: "Donor C (O−)" },
  { x: 30, y: 36, name: "Donor D (O+)" },
  { x: 80, y: 28, name: "Donor E (O+)" },
  { x: 20, y: 71, name: "Donor F (O−)" },
];

export function HeroMapIllustration() {
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStageIdx((s) => (s + 1) % STAGES.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, []);

  const stage = STAGES[stageIdx]!;
  const ringSizes = [
    stageIdx >= 0 ? "scale-100 opacity-90" : "scale-75 opacity-0",
    stageIdx >= 1 ? "scale-100 opacity-85" : "scale-75 opacity-30",
    stageIdx >= 2 ? "scale-100 opacity-85" : "scale-75 opacity-25",
  ];

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#FECDD3] bg-[radial-gradient(circle_at_50%_50%,#FFFFFF_0%,#FFF1F2_58%,#FFE4E6_100%)] p-5 shadow-[0_20px_50px_-24px_rgba(200,16,46,0.28)]">
      {/* Top Demo Badge */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#8B0015] shadow-sm">
          <Radio className="h-3 w-3 animate-pulse text-[#C8102E]" aria-hidden="true" />
          Demonstration · Sample Data
        </span>
        <span className="rounded-full bg-[#172033] px-3 py-1 text-[12px] font-bold text-white">
          {stage.km} KM active
        </span>
      </div>

      {/* Radar Canvas */}
      <div className="relative mx-auto mt-3 aspect-[4/3] w-full max-w-[440px]">
        {/* Subtle map grid */}
        <svg
          className="absolute inset-0 h-full w-full opacity-35"
          viewBox="0 0 400 300"
          aria-hidden="true"
        >
          <path
            d="M0 60 H400 M0 120 H400 M0 180 H400 M0 240 H400 M80 0 V300 M160 0 V300 M240 0 V300 M320 0 V300"
            stroke="#FDA4AF"
            strokeWidth="0.7"
            fill="none"
          />
          <path
            d="M35 280 Q140 200 200 150 T370 40"
            stroke="#FB7185"
            strokeWidth="2"
            strokeDasharray="6 6"
            fill="none"
            opacity="0.55"
          />
        </svg>

        {/* Expanding radius circles */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <span
            className={`block h-[240px] w-[240px] rounded-full border-2 border-dashed border-[#C8102E]/45 bg-[#C8102E]/[0.04] transition-all duration-700 ${ringSizes[2]}`}
          />
        </div>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <span
            className={`block h-[165px] w-[165px] rounded-full border-2 border-[#C8102E]/55 bg-[#C8102E]/[0.06] transition-all duration-700 ${ringSizes[1]}`}
          />
        </div>
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <span
            className={`block h-[92px] w-[92px] rounded-full border-2 border-[#C8102E] bg-[#C8102E]/10 transition-all duration-700 ${ringSizes[0]}`}
          />
          {stageIdx === 0 && (
            <span className="bc-radar-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#C8102E]" />
          )}
        </div>

        {/* Ring labels */}
        <span className="absolute left-1/2 top-[34%] -translate-x-1/2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#C8102E]">
          5 km
        </span>
        <span className="absolute left-1/2 top-[22%] -translate-x-1/2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#8B0015]">
          10 km
        </span>
        <span className="absolute left-1/2 top-[9%] -translate-x-1/2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#475569]">
          25 km
        </span>

        {/* Connection beam on Stage 3 (Donor accepted demo) */}
        {stageIdx === 2 && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line
              x1="50"
              y1="50"
              x2="70"
              y2="63"
              stroke="#16A34A"
              strokeWidth="0.9"
              strokeDasharray="2 1.5"
            />
          </svg>
        )}

        {/* Center Verified Hospital Hub */}
        <div className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C8102E] text-white shadow-lg ring-4 ring-white">
            <Building2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <span className="mt-1 whitespace-nowrap rounded-full bg-[#172033] px-2 py-0.5 text-[10px] font-bold text-white shadow">
            Verified Hospital
          </span>
        </div>

        {/* Donor Markers */}
        {PINS.map((pin, idx) => {
          const isActive = (stage.activePins as readonly number[]).includes(idx);
          const isAccepted = stageIdx === 2 && idx === 2;
          return (
            <div
              key={pin.name}
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500 ${
                isActive ? "scale-100 opacity-100" : "scale-50 opacity-0"
              }`}
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-md ${
                  isAccepted
                    ? "bg-[#16A34A] text-white ring-4 ring-[#16A34A]/25"
                    : "bg-[#8B0015] text-white"
                }`}
              >
                {isAccepted ? (
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Droplet className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
              </div>
              {isAccepted && (
                <span className="absolute left-1/2 top-9 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#16A34A] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  Donor Accepted
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Interactive Stage Indicator */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/95 p-3 shadow-sm">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#172033]">
          {stageIdx === 2 ? (
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
          ) : (
            <Radio className="h-4 w-4 text-[#C8102E]" aria-hidden="true" />
          )}
          <span>{stage.label}</span>
        </div>
        <div className="flex gap-1.5">
          {STAGES.map((s, idx) => (
            <button
              key={s.km}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                idx === stageIdx
                  ? "bg-[#C8102E] text-white"
                  : "bg-[#F1F5F9] text-[#475569] hover:bg-[#FFE4E6]"
              }`}
            >
              {s.km} km
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
