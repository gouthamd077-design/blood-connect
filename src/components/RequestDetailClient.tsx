"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
} from "lucide-react";
import { useLiveSync } from "@/lib/hooks/useLiveSync";
import { formatBloodGroup, getBloodComponentLabel } from "@/lib/domain/blood";
import { formatDateOnly, formatDateTime, formatRelativeTime } from "@/lib/format";
import type {
  BloodRequest,
  DonorResponse,
  PublicStockResult,
  UserRole,
} from "@/lib/types";
import { InteractiveDonorMap } from "./InteractiveDonorMap";
import { MandyaMap } from "./MandyaMap";
import {
  RequestStatusTracker,
  getTrackerStageFromRequest,
} from "./RequestStatusTracker";
import {
  StatusBadge,
  requestStatusToBadge,
  stockFreshnessToBadge,
} from "./StatusBadge";

export function RequestDetailClient({
  initialRequest,
  initialResponses,
  initialCounts,
  nearbyStock,
  viewerRole,
  isOwner,
  isVerifiedInstitution,
}: {
  initialRequest: BloodRequest;
  initialResponses: DonorResponse[];
  initialCounts: { invited: number; accepted: number; declined: number };
  nearbyStock: PublicStockResult[];
  viewerRole: UserRole;
  isOwner: boolean;
  isVerifiedInstitution: boolean;
}) {
  const [req, setReq] = useState(initialRequest);
  const [responses, setResponses] = useState(initialResponses);
  const [counts, setCounts] = useState(initialCounts);
  const [stock, setStock] = useState(nearbyStock);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const badge = requestStatusToBadge(req.status);
  const isClosed =
    req.status === "fulfilled" ||
    req.status === "cancelled" ||
    req.status === "expired";

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/requests/${req.id}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          request: BloodRequest;
          responses: DonorResponse[];
          counts: { invited: number; accepted: number; declined: number };
          nearbyStock: PublicStockResult[];
        };
        setReq(data.request);
        setResponses(data.responses);
        setCounts(data.counts);
        setStock(data.nearbyStock);
      }
    } finally {
      setLoading(false);
    }
  }, [req.id]);

  // Real-time status & consent contact sync between requester, donor & hospital
  useLiveSync(["requests", "responses", "stock"], () => {
    void reload();
  });

  async function runAction(
    action:
      | "hospital_approve"
      | "hospital_reject"
      | "hospital_request_info"
      | "hospital_flag_duplicate"
      | "provide_info"
      | "mark_in_progress"
      | "mark_fulfilled"
      | "cancel"
      | "approve_flagged"
      | "reject_flagged"
      | "run_matching"
  ) {
    setLoading(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Action failed.");
        return;
      }
      setMsg(`Updated (${action.replace(/_/g, " ")}).`);
      await reload();
    } catch {
      setErr("Network error while updating request.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#526074] hover:text-[#19283E]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </Link>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="bc-btn-neutral !min-h-[40px] !text-[13px]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh status
        </button>
      </div>

      {/* Emergency / Critical Banner */}
      {(req.urgency === "emergency" || req.urgency === "critical") && !isClosed && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-[#8B0015] px-5 py-3.5 text-white">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-[14px] font-semibold">
            {req.urgency === "critical" ? "Critical" : "Emergency"} request — coordinate
            directly with {req.hospitalName}. Accepting an invitation does not
            guarantee medical suitability or supply.
          </p>
        </div>
      )}

      {/* Header Summary Card */}
      <section className="bc-card-elevated bg-white p-6 md:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-semibold text-[#526074]">
              {req.id}
              {req.hospitalReferenceId ? ` • Ref: ${req.hospitalReferenceId}` : ""}
            </p>
            <h1 className="mt-0.5 text-[26px] font-extrabold text-[#19283E] md:text-[30px]">
              {req.hospitalName}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-[#526074]">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>{req.locality}</span>
              <span>•</span>
              <span>
                Needed by {formatDateOnly(req.neededByDate)}
                {req.neededByTime ? ` at ${req.neededByTime}` : ""}
              </span>
              <span>•</span>
              <span>Updated {formatRelativeTime(req.updatedAt)}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-[#FFF1F2] px-4 py-2 text-center">
              <p className="text-[26px] font-extrabold leading-tight text-[#C8102E]">
                {req.bloodGroupUnknown ? "TBD" : formatBloodGroup(req.bloodGroup)}
              </p>
              <p className="text-[11px] font-semibold text-[#8B0015]">
                {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[22px] font-extrabold text-[#19283E]">
                {req.unitsRequested}
              </p>
              <p className="text-[12px] text-[#526074]">unit(s)</p>
            </div>
          </div>
        </div>

        {/* 6-Stage Animated Request Lifecycle Tracker */}
        <RequestStatusTracker
          {...getTrackerStageFromRequest({
            status: req.status,
            escalationStage: req.escalationStage,
            acceptedCount: counts.accepted,
          })}
        />

        <div className="flex flex-wrap gap-2">
          <StatusBadge variant={badge.variant} label={badge.label} />
          <StatusBadge
            variant="neutral"
            label={`Search radius: ${req.currentRadiusKm} km (Stage ${req.escalationStage}/3)`}
          />
          {req.hospitalVerifiedByName && (
            <StatusBadge
              variant="verified"
              label={`Verified by ${req.hospitalVerifiedByName}`}
            />
          )}
          {req.supportingDocStoragePath && (isOwner || viewerRole === "admin" || isVerifiedInstitution) && (
            <a
              href={`/api/${req.supportingDocStoragePath}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C8102E]/30 bg-[#FFF1F2] px-3 py-1 text-[12px] font-semibold text-[#8B0015] hover:underline"
            >
              Private doc: {req.supportingDocFileName ?? "View document"}
            </a>
          )}
          {req.status === "pending_review" && req.flaggedReason && (
            <span className="text-[13px] font-medium text-[#734809] bg-[#FDF2DC] rounded-xl px-3 py-1">
              {req.flaggedReason}
            </span>
          )}
          {req.status === "needs_info" && req.infoRequestMessage && (
            <span className="text-[13px] font-medium text-[#8B0015] bg-[#FFF1F2] rounded-xl px-3 py-1">
              Hospital requested: {req.infoRequestMessage}
            </span>
          )}
        </div>

        {/* Counts */}
        <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-[#F7F5F2] p-4 text-center">
          <div>
            <p className="text-[22px] font-extrabold text-[#19283E]">
              {counts.invited}
            </p>
            <p className="text-[12px] font-medium text-[#526074]">
              Donors invited
            </p>
          </div>
          <div>
            <p className="text-[22px] font-extrabold text-[#18834B]">
              {counts.accepted}
            </p>
            <p className="text-[12px] font-medium text-[#526074]">Accepted</p>
          </div>
          <div>
            <p className="text-[22px] font-extrabold text-[#526074]">
              {counts.declined}
            </p>
            <p className="text-[12px] font-medium text-[#526074]">
              Declined (private)
            </p>
          </div>
        </div>

        {req.closureNotes && (
          <p className="mt-4 rounded-xl bg-[#F0EDE8] px-4 py-2.5 text-[14px] text-[#19283E]">
            <strong>Closure note:</strong> {req.closureNotes}
          </p>
        )}

        {/* Role-gated Actions */}
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#F0EDE8] pt-4">
          {(isVerifiedInstitution || viewerRole === "admin") &&
            (req.status === "pending_hospital_verification" || req.status === "needs_info") && (
              <>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runAction("hospital_approve")}
                  className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[42px] !text-[14px]"
                >
                  Approve &amp; start 5 km donor search
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runAction("hospital_request_info")}
                  className="bc-btn-neutral !min-h-[42px] !text-[14px]"
                >
                  Request more info
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runAction("hospital_flag_duplicate")}
                  className="bc-btn-neutral !min-h-[42px] !text-[14px]"
                >
                  Flag duplicate
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runAction("hospital_reject")}
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  Reject request
                </button>
              </>
            )}
          {viewerRole === "admin" && req.status === "pending_review" && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => runAction("approve_flagged")}
                className="bc-btn-primary !min-h-[42px] !text-[14px]"
              >
                Approve &amp; start matching
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => runAction("reject_flagged")}
                className="bc-btn-neutral !min-h-[42px] !text-[14px]"
              >
                Close as duplicate
              </button>
            </>
          )}

          {(isVerifiedInstitution || viewerRole === "admin") &&
            req.status === "matching" && (
              <button
                type="button"
                disabled={loading}
                onClick={() => runAction("mark_in_progress")}
                className="bc-btn-neutral !min-h-[42px] !text-[14px]"
              >
                Mark in progress
              </button>
            )}

          {(isVerifiedInstitution || viewerRole === "admin") &&
            (req.status === "matching" || req.status === "in_progress") && (
              <button
                type="button"
                disabled={loading}
                onClick={() => runAction("mark_fulfilled")}
                className="bc-btn-primary !bg-[#18834B] !border-[#18834B] hover:!bg-[#13693B] !min-h-[42px] !text-[14px]"
              >
                Confirm supply &amp; fulfill
              </button>
            )}

          {(isOwner || viewerRole === "admin") && !isClosed && (
            <button
              type="button"
              disabled={loading}
              onClick={() => runAction("cancel")}
              className="bc-btn-secondary !min-h-[42px] !text-[14px]"
            >
              Cancel request &amp; stop alerts
            </button>
          )}
        </div>

        {msg && (
          <p className="mt-3 text-[14px] font-medium text-[#18834B]" role="status">
            {msg}
          </p>
        )}
        {err && (
          <p className="mt-3 text-[14px] font-medium text-[#BE2142]" role="alert">
            {err}
          </p>
        )}
      </section>

      {/* Interactive Nearby Blood Donor Map for authorized verified requests */}
      {(isOwner || isVerifiedInstitution || viewerRole === "admin") &&
      (req.status === "matching" || req.status === "in_progress" || req.status === "fulfilled") ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[18px] font-bold text-[#0F172A]">
              Interactive nearby donor map ({req.currentRadiusKm} km search radius)
            </h2>
            <span className="text-[12px] text-[#64748B]">
              Privacy-protected approximate donor markers — exact home GPS is never exposed.
            </span>
          </div>
          <InteractiveDonorMap
            requestId={req.id}
            initialRadiusKm={req.currentRadiusKm}
            initialBloodGroup={req.bloodGroupUnknown ? "" : req.bloodGroup}
            initialComponent={req.bloodComponent ?? ""}
          />
        </section>
      ) : (
        <section className="bc-card bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-[#19283E]">
              Hospital location &amp; {req.currentRadiusKm} km search radius
            </h2>
            <span className="text-[12px] text-[#526074]">
              Individual donor markers unlock once the hospital verifies this request.
            </span>
          </div>
          <MandyaMap
            center={req.location}
            zoom={req.currentRadiusKm >= 25 ? 10 : req.currentRadiusKm >= 10 ? 11 : 12}
            radiusCircleKm={req.currentRadiusKm}
            heightClass="h-[300px]"
            markers={[
              {
                id: "req_hospital",
                title: req.hospitalName,
                subtitle: `Requested: ${formatBloodGroup(req.bloodGroup)}`,
                lat: req.location.lat,
                lng: req.location.lng,
                tone: "brand",
              },
              ...stock.map((s) => ({
                id: s.institutionId,
                title: s.institutionName,
                subtitle: `${s.distanceKm} km away`,
                badge: `${formatBloodGroup(s.bloodGroup)}: ${
                  s.availableUnits ?? "unreported"
                }`,
                lat: s.location.lat,
                lng: s.location.lng,
                tone:
                  s.freshnessState === "available"
                    ? ("verified" as const)
                    : ("pending" as const),
              })),
            ]}
          />
        </section>
      )}

      {/* Donor Responses */}
      <section className="bc-card bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-[#19283E]">
            Donor responses
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#526074]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Contact details appear only after consent and close on completion.
          </span>
        </div>

        {/* Authorised Requester Contact visible strictly to accepted/travelling donors while open */}
        {viewerRole === "donor" && !isClosed && req.contactPhone && (
          <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase text-[#166534]">
                Authorised Requester Contact (Unlocked After Acceptance)
              </p>
              <p className="text-[15px] font-extrabold text-[#0F172A]">
                {req.requesterName}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${req.contactPhone.replace(/[^+\d]/g, "")}`}
                className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[38px] !px-3.5 !text-[12px]"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Call Now ({req.contactPhone})
              </a>
              <a
                href={`https://wa.me/${req.contactPhone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[12px] !text-[#047857] !border-[#86EFAC]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>
        )}

        {responses.length === 0 ? (
          <p className="text-[14px] text-[#526074]">
            {req.status === "pending_review"
              ? "Donor matching will start only after administrator approval."
              : "No donor responses recorded yet."}
          </p>
        ) : (
          <div className="space-y-3">
            {responses.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E0D8] p-4"
              >
                <div>
                  <p className="font-semibold text-[#19283E]">
                    {r.donorName}{" "}
                    <span className="ml-1 text-[#BE2142]">
                      ({formatBloodGroup(r.donorBloodGroup)})
                    </span>
                  </p>
                  <p className="text-[13px] text-[#526074]">
                    Invited at {r.radiusStageKm} km stage • {r.distanceKm} km
                    approx. • {formatRelativeTime(r.respondedAt ?? r.invitedAt)}
                  </p>
                  {r.sharedContactPhone || r.sharedContactEmail ? (
                    <div className="mt-2 flex flex-wrap gap-3 text-[13px] font-semibold text-[#18834B]">
                      {r.sharedContactPhone && (
                        <>
                          <a
                            href={`tel:${r.sharedContactPhone.replace(/[^+\d]/g, "")}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-1 hover:bg-[#DCFCE7]"
                          >
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            Call Now ({r.sharedContactPhone})
                          </a>
                          <a
                            href={`https://wa.me/${r.sharedContactPhone.replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#86EFAC] bg-[#ECFDF5] px-2.5 py-1 text-[#047857] hover:bg-[#D1FAE5]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            WhatsApp
                          </a>
                        </>
                      )}
                      {r.sharedContactEmail && (
                        <a
                          href={`mailto:${r.sharedContactEmail}`}
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          {r.sharedContactEmail}
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[12px] text-[#526074]">
                      Contact details hidden (consent required / request closed).
                    </p>
                  )}
                </div>

                <StatusBadge
                  variant={
                    r.status === "on_the_way"
                      ? "pending"
                      : r.status === "accepted"
                        ? "verified"
                        : r.status === "declined" || r.status === "expired"
                          ? "unavailable"
                          : "matching"
                  }
                  label={
                    r.status === "on_the_way"
                      ? "On the way"
                      : r.status === "accepted"
                        ? "Accepted"
                        : r.status === "declined"
                          ? "Declined"
                          : r.status === "expired"
                            ? "Expired"
                            : "Invited"
                  }
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Nearby blood bank stock fallback */}
      <section className="bc-card bg-white p-6 space-y-4">
        <h2 className="text-[18px] font-bold text-[#19283E]">
          Nearby blood bank &amp; hospital stock ({formatBloodGroup(req.bloodGroup)})
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {stock.map((s) => {
            const stBadge = stockFreshnessToBadge(s.freshnessState);
            return (
              <div
                key={s.institutionId}
                className="rounded-xl border border-[#E5E0D8] p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#19283E]">
                      {s.institutionName}
                    </p>
                    <p className="text-[13px] text-[#526074]">
                      {s.locality} • {s.distanceKm} km
                    </p>
                  </div>
                  <p className="text-[20px] font-extrabold text-[#19283E]">
                    {s.availableUnits === null ? "—" : s.availableUnits}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge variant={stBadge.variant} label={stBadge.label} />
                  <span
                    className="flex items-center gap-1 text-[12px] text-[#526074]"
                    title={formatDateTime(s.lastUpdatedAt)}
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatRelativeTime(s.lastUpdatedAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
