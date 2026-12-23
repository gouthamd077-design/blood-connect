"use client";

import { CheckCircle2, Clock, Radio } from "lucide-react";

const STAGES = [
  { key: "submitted", label: "Request Submitted" },
  { key: "verified", label: "Hospital Verified" },
  { key: "searching", label: "Searching Nearby Donors" },
  { key: "expanding", label: "Expanding Search Radius" },
  { key: "accepted", label: "Donor Accepted" },
  { key: "completed", label: "Donation Completed" },
] as const;

export type TrackerStageIndex = 0 | 1 | 2 | 3 | 4 | 5;

export function getTrackerStageFromRequest(params: {
  status: string;
  escalationStage?: number;
  acceptedCount?: number;
}): { activeIndex: number; completedUpTo: number; failed?: boolean } {
  const { status, escalationStage = 1, acceptedCount = 0 } = params;
  if (status === "rejected" || status === "cancelled" || status === "expired") {
    return { activeIndex: -1, completedUpTo: 0, failed: true };
  }
  if (status === "fulfilled") return { activeIndex: -1, completedUpTo: 5 };
  if (status === "in_progress" || acceptedCount > 0) {
    return { activeIndex: 5, completedUpTo: 4 };
  }
  if (status === "matching") {
    if (escalationStage >= 2) return { activeIndex: 3, completedUpTo: 2 };
    return { activeIndex: 2, completedUpTo: 1 };
  }
  if (status === "pending_hospital_verification" || status === "needs_info" || status === "pending_review") {
    return { activeIndex: 1, completedUpTo: 0 };
  }
  return { activeIndex: 0, completedUpTo: -1 };
}

export function RequestStatusTracker({
  activeIndex,
  completedUpTo,
  failed = false,
  compact = false,
}: {
  activeIndex: number;
  completedUpTo: number;
  failed?: boolean;
  compact?: boolean;
}) {
  return (
    <ol
      aria-label="Blood request lifecycle tracker"
      className={`grid gap-2 ${
        compact ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-6"
      }`}
    >
      {STAGES.map((stage, idx) => {
        const isDone = idx <= completedUpTo && !failed;
        const isActive = idx === activeIndex && !failed;
        return (
          <li
            key={stage.key}
            className={`relative flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition-all duration-300 ${
              isDone
                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                : isActive
                  ? "border-[#C8102E] bg-[#FFF1F2] text-[#8B0015] shadow-sm"
                  : "border-[#E5E0D8] bg-[#F8FAFC] text-[#64748B]"
            }`}
          >
            {isDone ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            ) : isActive ? (
              <Radio className="h-4 w-4 shrink-0 animate-pulse text-[#C8102E]" aria-hidden="true" />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
            )}
            <span className="leading-snug">{stage.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
