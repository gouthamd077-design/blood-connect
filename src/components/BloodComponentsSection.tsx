"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { BLOOD_COMPONENTS, BLOOD_GROUPS, formatBloodGroup } from "@/lib/domain/blood";
import { StatusBadge, stockFreshnessToBadge } from "./StatusBadge";
import { formatRelativeTime } from "@/lib/format";

interface StockGroupSummary {
  bloodGroup: string;
  totalAvailable: number;
  latestTimestamp: string | null;
  state: "available" | "unavailable" | "outdated" | "unreported" | "unverified";
}

export function BloodComponentsSection({
  groupSummary,
}: {
  groupSummary: StockGroupSummary[];
}) {
  const [selectedCompId, setSelectedCompId] = useState(BLOOD_COMPONENTS[1]!.id);
  const activeComp =
    BLOOD_COMPONENTS.find((c) => c.id === selectedCompId) ?? BLOOD_COMPONENTS[0]!;

  return (
    <section
      id="components"
      className="bc-container py-12 md:py-16 space-y-10"
      aria-labelledby="components-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#C8102E]">
            Component-Aware Matching
          </span>
          <h2
            id="components-heading"
            className="mt-3 text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[36px]"
          >
            Blood Groups &amp; Blood Components
          </h2>
          <p className="mt-2 text-[15px] text-[#475569]">
            BloodConnect separates blood group from required blood component.
            Plasma (FFP), platelets, and packed red cells follow different
            compatibility rules — hospitals always confirm before notifications go
            out.
          </p>
        </div>
        <Link
          href="/dashboard/patient"
          className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#C8102E] hover:underline"
        >
          Request a specific component
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Interactive Blood Components Cards with fluid bag SVG illustration */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {BLOOD_COMPONENTS.map((comp) => {
          const active = comp.id === selectedCompId;
          return (
            <button
              key={comp.id}
              type="button"
              onClick={() => setSelectedCompId(comp.id)}
              className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                active
                  ? "border-[#C8102E] bg-[#FFF1F2] shadow-md"
                  : "border-[#E5E7EB] bg-white hover:border-[#C8102E]/60 hover:shadow-sm"
              }`}
            >
              <div className="flex items-start gap-3">
                {/* Custom Blood Bag SVG with subtle fluid animation */}
                <div
                  className="relative flex h-14 w-11 shrink-0 items-center justify-center rounded-xl border border-black/5 overflow-hidden"
                  style={{ backgroundColor: comp.fluidSoftBg }}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 44 56" className="h-14 w-11">
                    <rect x="19" y="1" width="6" height="8" rx="2" fill="#94A3B8" />
                    <rect x="9" y="9" width="26" height="39" rx="7" fill="#FFFFFF" stroke={comp.fluidColor} strokeWidth="2" />
                    <clipPath id={`bag-${comp.id}`}>
                      <rect x="10.5" y="10.5" width="23" height="36" rx="5.5" />
                    </clipPath>
                    <g clipPath={`url(#bag-${comp.id})`}>
                      <path
                        className="bc-fluid-wave"
                        d="M-10 30 Q4 26 18 30 T46 30 T74 30 V50 H-10 Z"
                        fill={comp.fluidColor}
                        opacity="0.9"
                      />
                    </g>
                    <rect x="15" y="18" width="14" height="2" rx="1" fill="#CBD5E1" />
                    <rect x="15" y="22" width="10" height="2" rx="1" fill="#CBD5E1" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-[14px] font-bold text-[#172033] leading-snug">
                    {comp.shortLabel}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#64748B]">
                    Storage: {comp.storageNote}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-[#475569]">
                {comp.description}
              </p>
            </button>
          );
        })}

        {/* Unknown blood group helper card */}
        <div className="flex flex-col justify-between rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4">
          <div>
            <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
              Unsure?
            </span>
            <h3 className="mt-2 text-[14px] font-bold text-[#172033]">
              Unknown / Hospital to Confirm
            </h3>
            <p className="mt-1 text-[12px] text-[#475569]">
              Both blood group and component can be marked{" "}
              <em>Hospital to Confirm</em> so matching safely waits for clinical
              verification.
            </p>
          </div>
          <Link
            href="/dashboard/patient"
            className="mt-3 text-[12px] font-bold text-[#C8102E] hover:underline"
          >
            Start a verified request →
          </Link>
        </div>
      </div>

      {/* Selected Component Compatibility Callout */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-5 py-4 text-[14px] text-[#8B0015]">
        <p className="flex items-start gap-2 max-w-3xl">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C8102E]" aria-hidden="true" />
          <span>
            <strong>{activeComp.label}:</strong> {activeComp.compatibilityRule}{" "}
            Final crossmatch and medical clearance always occur at the hospital
            blood centre.
          </span>
        </p>
      </div>

      {/* 8 Blood Groups Live Reported Snapshot */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
          <h3 className="text-[20px] font-bold text-[#172033]">
            Reported blood groups (live database snapshot)
          </h3>
          <span className="text-[12px] font-medium text-[#64748B]">
            Click any group to search nearby centres
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {BLOOD_GROUPS.map((bg) => {
            const item = groupSummary.find((g) => g.bloodGroup === bg) ?? {
              bloodGroup: bg,
              totalAvailable: 0,
              latestTimestamp: null,
              state: "unreported" as const,
            };
            const badge = stockFreshnessToBadge(item.state);
            return (
              <Link
                key={bg}
                href={`/find-blood?group=${encodeURIComponent(bg)}`}
                className="bc-card flex flex-col justify-between p-4 transition-all hover:border-[#C8102E] hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[24px] font-extrabold text-[#172033]">
                    {formatBloodGroup(bg)}
                  </span>
                  <span className="text-right text-[20px] font-bold text-[#C8102E]">
                    {item.state === "unreported" ? "—" : item.totalAvailable}
                    <span className="block text-[11px] font-medium text-[#64748B]">
                      fresh units
                    </span>
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  <StatusBadge
                    variant={badge.variant}
                    label={badge.label}
                    className="!text-[12px] !px-2.5 !py-0.5"
                  />
                  <p className="flex items-center gap-1 text-[12px] text-[#64748B]">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{formatRelativeTime(item.latestTimestamp)}</span>
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
