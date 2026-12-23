"use client";

import { useState } from "react";
import { Check, Info, X } from "lucide-react";
import {
  SIMPLE_BLOOD_COMPONENTS,
  type SimpleBloodComponentCard,
} from "@/lib/demo/mandya-demo";
import type { BloodComponent } from "@/lib/types";

function AnimatedBloodBag({
  card,
  selected,
}: {
  card: SimpleBloodComponentCard;
  selected: boolean;
}) {
  const liquidTop = 26 + Math.round(((100 - card.fillPercent) / 100) * 44);
  const liquidHeight = 76 - liquidTop;
  return (
    <svg
      viewBox="0 0 64 90"
      className="h-16 w-12 shrink-0"
      aria-hidden="true"
    >
      {/* Hanging loop & top tubing */}
      <circle cx="32" cy="8" r="4" fill="none" stroke="#94A3B8" strokeWidth="2.5" />
      <rect x="29" y="12" width="6" height="8" rx="2" fill="#CBD5E1" />
      <rect x="19" y="15" width="4" height="5" rx="1" fill="#CBD5E1" />
      <rect x="41" y="15" width="4" height="5" rx="1" fill="#CBD5E1" />

      {/* Outer bag shell */}
      <rect
        x="10"
        y="20"
        width="44"
        height="58"
        rx="10"
        fill="#FFFFFF"
        stroke={selected ? card.liquidColor : "#CBD5E1"}
        strokeWidth={selected ? "3" : "2"}
      />

      {/* Fluid fill clipped cleanly inside bag */}
      <defs>
        <clipPath id={`bag-clip-${card.id}`}>
          <rect x="12" y="22" width="40" height="54" rx="8" />
        </clipPath>
      </defs>
      <g clipPath={`url(#bag-clip-${card.id})`}>
        <rect
          x="10"
          y={liquidTop}
          width="44"
          height={liquidHeight + 6}
          fill={card.liquidColor}
          className="bc-bag-liquid"
        />
        <ellipse
          cx="32"
          cy={liquidTop}
          rx="22"
          ry="3.5"
          fill={card.liquidHighlight}
          opacity="0.7"
          className="bc-bag-wave"
        />
        {/* Subtle glass shine */}
        <rect x="16" y="26" width="5" height="44" rx="2.5" fill="#FFFFFF" opacity="0.28" />
      </g>

      {/* Center white label strip */}
      <rect x="18" y="42" width="28" height="14" rx="3" fill="#FFFFFF" opacity="0.92" />
      <line x1="22" y1="47" x2="42" y2="47" stroke={card.liquidColor} strokeWidth="2" strokeLinecap="round" />
      <line x1="22" y1="52" x2="36" y2="52" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />

      {/* Bottom port */}
      <rect x="28" y="78" width="8" height="7" rx="2" fill="#CBD5E1" />
    </svg>
  );
}

export function SimpleBloodComponentCards({
  value,
  onChange,
}: {
  value: BloodComponent;
  onChange: (next: BloodComponent) => void;
}) {
  const [learnMoreCard, setLearnMoreCard] = useState<SimpleBloodComponentCard | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {SIMPLE_BLOOD_COMPONENTS.map((card) => {
          const selected = value === card.id;
          return (
            <div
              key={card.id}
              className={`group flex flex-col justify-between rounded-2xl border-2 p-4 transition-all ${
                selected
                  ? "border-[#DC2626] bg-[#FEF2F2]/60 shadow-md"
                  : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:shadow-sm"
              }`}
            >
              <button
                type="button"
                onClick={() => onChange(card.id)}
                className="flex flex-1 flex-col text-left focus:outline-none"
                aria-pressed={selected}
              >
                <div className="flex w-full items-start justify-between gap-3">
                  <div
                    className="rounded-xl p-2"
                    style={{ backgroundColor: card.softBg }}
                  >
                    <AnimatedBloodBag card={card} selected={selected} />
                  </div>
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                      selected
                        ? "border-[#DC2626] bg-[#DC2626] text-white"
                        : "border-[#CBD5E1] bg-white text-transparent"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>

                <h3 className="mt-3 text-[16px] font-extrabold text-[#0F172A]">
                  {card.title}
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-[#475569]">
                  {card.shortDescription}
                </p>
              </button>

              <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0]/80 pt-2.5">
                <span className="text-[11px] font-semibold text-[#64748B]">
                  {selected ? "Selected" : "Tap card to select"}
                </span>
                <button
                  type="button"
                  onClick={() => setLearnMoreCard(card)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  Learn More
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-[#475569]">
        <strong>Simple guidance:</strong> Patients and families should not have to
        diagnose their own medical requirement. If unsure, pick{" "}
        <strong>I Don&apos;t Know</strong> — the hospital will confirm the final
        blood component and matching rules before donors are notified.
      </p>

      {/* Learn More Modal */}
      {learnMoreCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="learn-more-title"
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs"
          onClick={() => setLearnMoreCard(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="rounded-xl p-2"
                  style={{ backgroundColor: learnMoreCard.softBg }}
                >
                  <AnimatedBloodBag card={learnMoreCard} selected />
                </div>
                <div>
                  <span className="inline-flex rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#DC2626]">
                    Plain-English Guide
                  </span>
                  <h4
                    id="learn-more-title"
                    className="mt-1 text-[20px] font-extrabold text-[#0F172A]"
                  >
                    {learnMoreCard.title}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLearnMoreCard(null)}
                aria-label="Close guide"
                className="rounded-full border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-[14px] text-[#334155]">
              <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  What is it?
                </p>
                <p className="mt-1">{learnMoreCard.learnMore.whatItIs}</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  When do doctors use it?
                </p>
                <p className="mt-1">{learnMoreCard.learnMore.whenDoctorsUseIt}</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  How is it stored?
                </p>
                <p className="mt-1">{learnMoreCard.learnMore.storageAndHandling}</p>
              </div>
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-[#7F1D1D]">
                <p className="text-[11px] font-bold uppercase tracking-wide">
                  Hospital Confirmation
                </p>
                <p className="mt-1">{learnMoreCard.learnMore.importantNote}</p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setLearnMoreCard(null)}
                className="bc-btn-neutral !min-h-[42px] !text-[13px]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(learnMoreCard.id);
                  setLearnMoreCard(null);
                }}
                className="bc-btn-primary !min-h-[42px] !text-[13px]"
              >
                Select {learnMoreCard.title}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
