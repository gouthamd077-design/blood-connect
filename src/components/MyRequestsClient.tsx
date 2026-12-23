"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { formatBloodGroup, getBloodComponentLabel } from "@/lib/domain/blood";
import { formatDateOnly } from "@/lib/format";
import type { BloodRequest } from "@/lib/types";
import { StatusBadge, requestStatusToBadge } from "./StatusBadge";
import { RequestStatusTracker, getTrackerStageFromRequest } from "./RequestStatusTracker";

type Tab = "active" | "pending" | "completed" | "cancelled";

export type MyRequestRow = BloodRequest & {
  counts: { invited: number; accepted: number; declined: number };
};

export function MyRequestsClient({ requests }: { requests: MyRequestRow[] }) {
  const [tab, setTab] = useState<Tab>("active");

  const buckets: Record<Tab, MyRequestRow[]> = {
    active: requests.filter((r) => r.status === "matching" || r.status === "in_progress"),
    pending: requests.filter(
      (r) =>
        r.status === "pending_hospital_verification" ||
        r.status === "needs_info" ||
        r.status === "pending_review"
    ),
    completed: requests.filter((r) => r.status === "fulfilled"),
    cancelled: requests.filter(
      (r) => r.status === "cancelled" || r.status === "rejected" || r.status === "expired"
    ),
  };

  const visible = buckets[tab];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A] md:text-[34px]">
            My Requests
          </h1>
          <p className="mt-1 text-[15px] text-[#64748B]">
            Track hospital verification, blood bank confirmations, and expanding
            donor matching in real time.
          </p>
        </div>
        <Link href="/request-blood" className="bc-btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Blood Request
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Request status tabs">
        {(
          [
            ["active", "Active"],
            ["pending", "Pending"],
            ["completed", "Completed"],
            ["cancelled", "Cancelled"],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-2 text-[13px] font-bold transition-colors cursor-pointer ${
              tab === key
                ? "bg-[#DC2626] text-white"
                : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#DC2626]"
            }`}
          >
            {label} ({buckets[key].length})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bc-card bg-white p-10 text-center">
          <p className="text-[17px] font-bold text-[#0F172A]">
            No {tab} requests right now
          </p>
          <p className="mt-1 text-[14px] text-[#64748B]">
            Need blood urgently? Start a hospital-verified request or search
            nearby blood banks immediately.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/request-blood" className="bc-btn-primary !min-h-[42px] !text-[14px]">
              Request Blood
            </Link>
            <Link href="/blood-banks" className="bc-btn-neutral !min-h-[42px] !text-[14px]">
              Search Blood Banks
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((req) => {
            const badge = requestStatusToBadge(req.status);
            return (
              <article key={req.id} className="bc-card bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-xl bg-[#FEF2F2] px-3 py-1 text-[18px] font-extrabold text-[#DC2626]">
                        {req.bloodGroupUnknown ? "TBD" : formatBloodGroup(req.bloodGroup)}
                      </span>
                      <span className="text-[16px] font-bold text-[#0F172A]">
                        {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)}
                      </span>
                      <StatusBadge variant={badge.variant} label={badge.label} />
                    </div>
                    <p className="mt-1.5 text-[14px] text-[#64748B]">
                      <strong>{req.hospitalName}</strong> · {req.locality} · Needed{" "}
                      {formatDateOnly(req.neededByDate)} · ID {req.id}
                    </p>
                  </div>

                  <Link
                    href={`/requests/${req.id}`}
                    className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Track Request
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <RequestStatusTracker
                  compact
                  {...getTrackerStageFromRequest({
                    status: req.status,
                    escalationStage: req.escalationStage,
                    acceptedCount: req.counts.accepted,
                  })}
                />

                <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-center sm:grid-cols-5">
                  <div>
                    <p className="text-[16px] font-extrabold text-[#0F172A]">{req.unitsRequested}</p>
                    <p className="text-[11px] text-[#64748B]">Required</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-extrabold text-[#16A34A]">{req.counts.accepted}</p>
                    <p className="text-[11px] text-[#64748B]">Accepted*</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-extrabold text-[#0F172A]">{req.counts.invited}</p>
                    <p className="text-[11px] text-[#64748B]">Donors Notified</p>
                  </div>
                  <div>
                    <p className="text-[16px] font-extrabold text-[#DC2626]">{req.currentRadiusKm} km</p>
                    <p className="text-[11px] text-[#64748B]">Search Radius</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-[14px] font-bold uppercase text-[#0F172A]">{req.urgency}</p>
                    <p className="text-[11px] text-[#64748B]">Urgency</p>
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  *Donor acceptance does not confirm final blood availability until
                  the hospital completes screening and confirms supply.
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
