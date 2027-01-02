"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
} from "lucide-react";
import { DONATION_BADGES, formatBloodGroup } from "@/lib/domain/blood";
import { useLiveSync } from "@/lib/hooks/useLiveSync";
import { formatDateOnly, formatRelativeTime } from "@/lib/format";
import type {
  CertificateRecord,
  DonationRecord,
  DonationType,
  DonorProfile,
  DonorResponse,
} from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

interface EnrichedInvitation extends DonorResponse {
  requestSummary: {
    id: string;
    hospitalName: string;
    locality: string;
    bloodGroup: string;
    unitsRequested: number;
    urgency: string;
    status: string;
    neededByDate: string;
    expiresAt: string;
  } | null;
}

interface NearbyVerifiedRequest {
  id: string;
  hospitalName: string;
  locality: string;
  bloodGroup: string;
  bloodGroupUnknown: boolean;
  bloodComponentLabel: string;
  unitsRequested: number;
  urgency: string;
  neededByDate: string;
  distanceKm: number;
  alreadyInvited: boolean;
}

export function DonorDashboardClient({
  initialProfile,
  initialInvitations,
  initialNearbyRequests = [],
  initialDonations,
  initialCertificates,
}: {
  initialProfile: DonorProfile;
  initialInvitations: EnrichedInvitation[];
  initialNearbyRequests?: NearbyVerifiedRequest[];
  initialDonations: DonationRecord[];
  initialCertificates: CertificateRecord[];
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [nearbyRequests, setNearbyRequests] = useState<NearbyVerifiedRequest[]>(
    initialNearbyRequests
  );
  const [donations, setDonations] = useState(initialDonations);
  const [certificates, setCertificates] = useState(initialCertificates);

  // Explicit contact consent modal before acceptance
  const [consentTarget, setConsentTarget] = useState<EnrichedInvitation | null>(
    null
  );
  const [consentChecked, setConsentChecked] = useState(false);

  // Log donation form
  const [donDate, setDonDate] = useState(new Date().toISOString().slice(0, 10));
  const [donType, setDonType] = useState<DonationType>("whole_blood");
  const [donFacility, setDonFacility] = useState("");
  const [donLocation, setDonLocation] = useState(initialProfile.city || "");
  const [donBusy, setDonBusy] = useState(false);
  const [donMessage, setDonMessage] = useState<string | null>(null);
  const [donError, setDonError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() =>
    initialProfile.availabilityExpiresAt
      ? new Date(initialProfile.updatedAt).getTime()
      : 0
  );

  const refresh = useCallback(async () => {
    const res = await fetch("/api/donor/profile", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        profile: DonorProfile;
        invitations: EnrichedInvitation[];
        nearbyRequests?: NearbyVerifiedRequest[];
        donations: DonationRecord[];
        certificates: CertificateRecord[];
      };
      setProfile(data.profile);
      setInvitations(data.invitations);
      if (data.nearbyRequests) setNearbyRequests(data.nearbyRequests);
      setDonations(data.donations);
      setCertificates(data.certificates);
      setNowMs(new Date(data.profile.updatedAt).getTime());
    }
  }, []);

  // Real-time two-way sync: incoming hospital-verified requests & status updates appear automatically
  useLiveSync(["responses", "requests", "notifications"], () => {
    void refresh();
  });

  async function updateAvailability(action: "confirm_availability" | "pause_availability") {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/donor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not update availability.");
      setMessage(
        action === "confirm_availability"
          ? "Availability confirmed. Remember: final medical screening happens at the blood centre."
          : "Availability paused. You will not receive new invitations."
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function weeklyConfirm(
    action: "available" | "unavailable" | "recently_donated"
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/donor/weekly-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save weekly confirmation.");
      setMessage(
        action === "available"
          ? "Weekly availability confirmed for 7 days."
          : action === "recently_donated"
            ? "Thank you for donating! Your profile is paused for the required recovery interval."
            : "Marked currently unavailable."
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Weekly confirmation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSetting(
    field: "notificationOptIn" | "locationConsent" | "achievementsPublic",
    nextVal: boolean
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/donor/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", [field]: nextVal }),
      });
      if (!res.ok) throw new Error("Could not save preference.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preference.");
    } finally {
      setBusy(false);
    }
  }

  async function respondToInvitation(
    requestId: string,
    decision: "accepted" | "on_the_way" | "declined",
    consent = false
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/requests/${requestId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, consentToShareContact: consent }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Response failed.");
      setConsentTarget(null);
      setConsentChecked(false);
      setMessage(
        decision === "accepted"
          ? "Accepted. Your contact details are now shared only until the request closes."
          : decision === "on_the_way"
            ? "Marked On My Way — the hospital and requester now see your orange travelling marker (no live GPS tracking)."
            : "Invitation declined or withdrawn privately. No contact details are shared."
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit response.");
    } finally {
      setBusy(false);
    }
  }

  async function submitDonation(e: React.FormEvent) {
    e.preventDefault();
    setDonBusy(true);
    setBusy(true);
    setDonError(null);
    setDonMessage(null);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/donations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donationDate: donDate,
          donationType: donType,
          facilityName: donFacility,
          location: donLocation,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not record donation.");
      setDonFacility("");
      const okMsg =
        "Donation submitted for staff verification! Your record is now listed under Submitted donation records.";
      setDonMessage(okMsg);
      setMessage(okMsg);
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save donation.";
      setDonError(msg);
      setError(msg);
    } finally {
      setDonBusy(false);
      setBusy(false);
    }
  }

  const verifiedDonations = donations.filter((d) => d.status === "verified");
  const isFresh =
    profile.available &&
    !profile.pausedByDonor &&
    Boolean(
      profile.availabilityExpiresAt &&
        new Date(profile.availabilityExpiresAt).getTime() > nowMs
    );

  return (
    <div className="space-y-8">
      {/* Header & Availability Control */}
      <section className="bc-card-elevated bg-white p-6 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-semibold text-[#526074]">
              Donor profile • {profile.locality}
            </p>
            <h1 className="mt-0.5 text-[28px] font-extrabold text-[#19283E]">
              {profile.name}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#FAE8EC] px-3 py-1 text-[13px] font-bold text-[#BE2142]">
                {formatBloodGroup(profile.bloodGroup)}
              </span>
              <StatusBadge
                variant={isFresh ? "verified" : "unavailable"}
                label={
                  isFresh
                    ? "Available (confirmed)"
                    : profile.pausedByDonor
                      ? "Paused"
                      : "Needs reconfirmation"
                }
              />
              <StatusBadge
                variant={
                  profile.screeningStatus === "basic_criteria_satisfied"
                    ? "verified"
                    : profile.screeningStatus === "possible_temporary_deferral"
                      ? "pending"
                      : "neutral"
                }
                label={
                  profile.screeningStatus === "basic_criteria_satisfied"
                    ? "Pre-check: basic criteria satisfied"
                    : profile.screeningStatus === "possible_temporary_deferral"
                      ? "Pre-check: temporary deferral"
                      : profile.screeningStatus === "medical_review_required"
                        ? "Pre-check: medical review"
                        : "Pre-check not completed"
                }
              />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-[#526074]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Last confirmed:{" "}
              {profile.availabilityConfirmedAt
                ? formatRelativeTime(profile.availabilityConfirmedAt)
                : "Never"}
              {isFresh && profile.availabilityExpiresAt
                ? ` • Expires ${formatRelativeTime(profile.availabilityExpiresAt).replace(" ago", "")} (24h rule)`
                : " • Confirm every 24h to receive matching invitations"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy || profile.screeningStatus !== "basic_criteria_satisfied"}
              onClick={() => updateAvailability("confirm_availability")}
              className="bc-btn-primary !min-h-[44px]"
              title={
                profile.screeningStatus !== "basic_criteria_satisfied"
                  ? "Pass the preliminary eligibility criteria check first"
                  : undefined
              }
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              Available to Donate
            </button>
              <Link
                href="/donate/register"
                className="bc-btn-neutral !min-h-[44px]"
              >
                Edit Donor Details
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={() => updateAvailability("pause_availability")}
                className="bc-btn-neutral !min-h-[44px]"
              >
                <PauseCircle className="h-4 w-4" aria-hidden="true" />
                Currently Unavailable
              </button>
          </div>
        </div>

        {/* Strict Eligibility Criteria Gate */}
        {profile.screeningStatus !== "basic_criteria_satisfied" && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4"
          >
            <div className="flex items-start gap-2.5 max-w-2xl">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <div className="text-[14px] text-[#7F1D1D]">
                <p className="font-bold">
                  Step required: Pass eligibility criteria before applying to donate
                </p>
                <p className="mt-0.5 text-[13px]">
                  Your profile is currently{" "}
                  <strong>
                    {profile.screeningStatus.replace(/_/g, " ")}
                  </strong>
                  . Complete the preliminary English/Kannada criteria check first.
                  Availability stays locked until you pass basic criteria (final
                  screening always happens at the blood centre).
                </p>
              </div>
            </div>
            <Link
              href="/eligibility"
              className="bc-btn-primary !min-h-[42px] !px-4 !text-[13px]"
            >
              Complete Eligibility Check →
            </Link>
          </div>
        )}

        {/* Weekly Donor Availability Confirmation (Module 9) */}
        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-bold text-[#0F172A]">
                Weekly availability check-in
              </p>
              <p className="text-[12px] text-[#64748B]">
                Hi! Are you currently available to donate blood if someone nearby
                needs your help? Availability does not replace medical screening.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || profile.screeningStatus !== "basic_criteria_satisfied"}
                onClick={() => weeklyConfirm("available")}
                className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[38px] !px-3.5 !text-[12px]"
              >
                Yes, I am available
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => weeklyConfirm("unavailable")}
                className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[12px]"
              >
                Currently unavailable
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => weeklyConfirm("recently_donated")}
                className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[12px]"
              >
                I recently donated
              </button>
              <Link
                href="/profile"
                className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[12px]"
              >
                Update location
              </Link>
            </div>
          </div>
        </div>

        {/* Privacy & Opt-in Controls */}
        <div className="mt-5 grid gap-3 border-t border-[#F0EDE8] pt-4 sm:grid-cols-3 text-[13px]">
          <label className="flex items-center gap-2 cursor-pointer text-[#19283E]">
            <input
              type="checkbox"
              checked={profile.notificationOptIn}
              onChange={(e) => toggleSetting("notificationOptIn", e.target.checked)}
              className="h-4 w-4 accent-[#BE2142]"
            />
            <span>Receive request invitations</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#19283E]">
            <input
              type="checkbox"
              checked={profile.locationConsent}
              onChange={(e) => toggleSetting("locationConsent", e.target.checked)}
              className="h-4 w-4 accent-[#BE2142]"
            />
            <span>Private distance matching consent</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-[#19283E]">
            <input
              type="checkbox"
              checked={profile.achievementsPublic}
              onChange={(e) => toggleSetting("achievementsPublic", e.target.checked)}
              className="h-4 w-4 accent-[#BE2142]"
            />
            <span>Allow sharing certificates publicly</span>
          </label>
        </div>

        <p className="mt-3 text-[13px] text-[#526074]">
          Need to update your bilingual pre-check?{" "}
          <Link href="/eligibility" className="font-semibold text-[#BE2142] hover:underline">
            Open education guide &amp; pre-check
          </Link>
          . Preliminary check only — the blood centre makes the final decision
          after in-person screening and haemoglobin testing.
        </p>

        {message && (
          <p role="status" className="mt-3 rounded-xl bg-[#E6F5ED] px-3.5 py-2 text-[14px] font-medium text-[#115E36]">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-[#FCF6F5] px-3.5 py-2 text-[14px] font-medium text-[#751D29]">
            {error}
          </p>
        )}
      </section>

      {/* Nearby Blood Requests (Hospital-Verified, Live Synced) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold text-[#19283E]">
            Nearby Blood Requests ({nearbyRequests.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#15803D]">
            <span className="h-2 w-2 rounded-full bg-[#16A34A] animate-pulse" />
            Live hospital-verified requests
          </span>
        </div>
        {nearbyRequests.length === 0 ? (
          <div className="bc-card p-5 text-[14px] text-[#526074]">
            No active hospital-verified blood requests near your location right now.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {nearbyRequests.map((nr) => (
              <article key={nr.id} className="bc-card bg-white p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0F172A]">{nr.hospitalName}</p>
                    <p className="text-[12px] text-[#64748B]">
                      {nr.locality} · ~{nr.distanceKm} km away · By{" "}
                      {formatDateOnly(nr.neededByDate)}
                    </p>
                  </div>
                  <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-1 text-[13px] font-extrabold text-[#DC2626]">
                    {nr.bloodGroupUnknown
                      ? "TBD"
                      : formatBloodGroup(nr.bloodGroup as Parameters<typeof formatBloodGroup>[0])}
                  </span>
                </div>
                <p className="text-[12px] text-[#334155]">
                  {nr.bloodComponentLabel} · {nr.unitsRequested} unit(s) ·{" "}
                  <strong className="uppercase text-[#B91C1C]">{nr.urgency}</strong>
                </p>
                {nr.alreadyInvited ? (
                  <p className="text-[12px] font-semibold text-[#15803D]">
                    Invitation received — respond in the section below.
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    Matching runs automatically when your eligibility &amp; availability are active.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Invitations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold text-[#19283E]">
            Request invitations ({invitations.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#526074]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Home coordinates stay private always.
          </span>
        </div>

        {invitations.length === 0 ? (
          <div className="bc-card p-6 text-[15px] text-[#526074]">
            No invitations right now. Confirm your availability to be included
            when nearby compatible requests open.
          </div>
        ) : (
          <div className="space-y-3">
            {invitations.map((inv) => (
              <article
                key={inv.id}
                className="bc-card flex flex-wrap items-center justify-between gap-4 bg-white p-5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[17px] font-bold text-[#19283E]">
                      {inv.requestSummary?.hospitalName ?? inv.requestId}
                    </h3>
                    {inv.requestSummary?.urgency === "emergency" && (
                      <StatusBadge variant="emergency" label="Emergency" />
                    )}
                    <StatusBadge
                      variant={
                        inv.status === "on_the_way"
                          ? "pending"
                          : inv.status === "accepted"
                            ? "verified"
                            : inv.status === "declined" || inv.status === "expired"
                              ? "unavailable"
                              : "matching"
                      }
                      label={
                        inv.status === "on_the_way"
                          ? "Travelling to hospital"
                          : inv.status
                      }
                    />
                  </div>
                  <p className="text-[14px] text-[#526074]">
                    {inv.requestSummary
                      ? `Needs ${inv.requestSummary.unitsRequested} unit(s) of ${formatBloodGroup(
                          inv.requestSummary.bloodGroup as Parameters<typeof formatBloodGroup>[0]
                        )} • By ${formatDateOnly(inv.requestSummary.neededByDate)}`
                      : inv.requestId}{" "}
                    • ~{inv.distanceKm} km away
                  </p>
                </div>

                {inv.status === "invited" &&
                  inv.requestSummary?.status === "matching" && (
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConsentTarget(inv);
                          setConsentChecked(false);
                        }}
                        className="bc-btn-primary !min-h-[42px] !text-[14px]"
                      >
                        Accept with consent
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          respondToInvitation(inv.requestId, "declined", false)
                        }
                        className="bc-btn-neutral !min-h-[42px] !text-[14px]"
                      >
                        Decline privately
                      </button>
                    </div>
                  )}

                {(inv.status === "accepted" || inv.status === "on_the_way") && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {inv.status === "accepted" &&
                      (inv.requestSummary?.status === "matching" ||
                        inv.requestSummary?.status === "in_progress") && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            respondToInvitation(inv.requestId, "on_the_way", true)
                          }
                          className="bc-btn-primary !bg-[#EA580C] !border-[#EA580C] hover:!bg-[#C2410C] !min-h-[40px] !px-4 !text-[13px]"
                        >
                          On My Way
                        </button>
                      )}
                    {(inv.requestSummary?.status === "matching" ||
                      inv.requestSummary?.status === "in_progress") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          respondToInvitation(inv.requestId, "declined", false)
                        }
                        className="bc-btn-neutral !min-h-[40px] !px-3.5 !text-[13px]"
                      >
                        Withdraw
                      </button>
                    )}
                    <Link
                      href={`/requests/${inv.requestId}`}
                      className="text-[14px] font-semibold text-[#BE2142] hover:underline"
                    >
                      View request status →
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Consent modal before accepting */}
      {consentTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="consent-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-5"
        >
          <div className="bc-card-elevated w-full max-w-md bg-white p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-6 w-6 text-[#18834B]" />
              <div>
                <h3
                  id="consent-modal-title"
                  className="text-[19px] font-bold text-[#19283E]"
                >
                  Confirm contact sharing consent
                </h3>
                <p className="mt-1 text-[14px] text-[#526074]">
                  For request <strong>{consentTarget.requestId}</strong> at{" "}
                  <strong>{consentTarget.requestSummary?.hospitalName}</strong>:
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 rounded-xl bg-[#F7F5F2] p-3.5 text-[14px] text-[#19283E]">
              <li>• Shared: your phone ({profile.phone}) and email ({profile.email})</li>
              <li>• Shared with: the requester and verified hospital staff</li>
              <li>• Kept private: your home coordinates are never shared</li>
              <li>• Access stops automatically when the request closes</li>
            </ul>

            <label className="flex items-start gap-2 text-[14px] text-[#19283E]">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#BE2142]"
              />
              <span>I consent to share these details for this request only.</span>
            </label>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConsentTarget(null)}
                className="bc-btn-neutral !min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!consentChecked || busy}
                onClick={() =>
                  respondToInvitation(consentTarget.requestId, "accepted", true)
                }
                className="bc-btn-primary !min-h-[42px]"
              >
                Confirm &amp; accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* My Impact & Certificates */}
      <section className="space-y-5">
        <div>
          <h2 className="text-[20px] font-bold text-[#19283E]">
            My impact &amp; verified certificates
          </h2>
          <p className="text-[14px] text-[#526074]">
            Only staff-verified donations count toward milestones. Certificates
            exclude medical details and stay private by default.
          </p>
        </div>

        {verifiedDonations.length > 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#B6E0C9] bg-[#E6F5ED] p-4">
            <CheckCircle2 className="h-7 w-7 text-[#18834B] shrink-0" />
            <div>
              <p className="text-[18px] font-extrabold text-[#18834B]">
                You Made a Difference!
              </p>
              <p className="text-[14px] text-[#115E36]">
                {verifiedDonations.length} verified donation record
                {verifiedDonations.length === 1 ? "" : "s"} recorded.
              </p>
            </div>
          </div>
        )}

        {/* Badges: 1, 3, 5, 10 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DONATION_BADGES.map((b) => {
            const unlocked = verifiedDonations.length >= b.count;
            return (
              <div
                key={b.count}
                className={`bc-card p-4 text-center ${
                  unlocked ? "border-[#18834B] bg-[#F5FBF8]" : "opacity-65"
                }`}
              >
                <Award
                  className={`mx-auto h-6 w-6 ${
                    unlocked ? "text-[#18834B]" : "text-[#526074]"
                  }`}
                />
                <p className="mt-2 text-[15px] font-bold text-[#19283E]">
                  {b.count} donation{b.count === 1 ? "" : "s"}
                </p>
                <p className="text-[12px] text-[#526074]">{b.title}</p>
              </div>
            );
          })}
        </div>

        {/* Certificates list */}
        {certificates.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-[16px] font-bold text-[#19283E]">
              Downloadable PDF certificates
            </h3>
            {certificates.map((c) => (
              <div
                key={c.id}
                className="bc-card flex flex-wrap items-center justify-between gap-3 bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-[#18834B]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#19283E]">
                      {c.id} — {c.facilityName}
                    </p>
                    <p className="text-[13px] text-[#526074]">
                      Donated {formatDateOnly(c.donationDate)} • Status: Verified
                    </p>
                  </div>
                </div>
                <a
                  href={`/api/certificates/${c.id}/pdf`}
                  className="bc-btn-secondary !min-h-[40px] !text-[13px]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        )}

        {/* Log donation form + history */}
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={submitDonation} className="bc-card bg-white p-5 space-y-3.5">
            <h3 className="text-[17px] font-bold text-[#19283E]">
              Log a donation for verification
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="don-date" className="mb-1 block text-[13px] font-semibold">
                  Date
                </label>
                <input
                  id="don-date"
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={donDate}
                  onChange={(e) => setDonDate(e.target.value)}
                  className="bc-input"
                />
              </div>
              <div>
                <label htmlFor="don-type" className="mb-1 block text-[13px] font-semibold">
                  Type
                </label>
                <select
                  id="don-type"
                  value={donType}
                  onChange={(e) => setDonType(e.target.value as DonationType)}
                  className="bc-input"
                >
                  <option value="whole_blood">Whole blood</option>
                  <option value="platelets">Platelets</option>
                  <option value="plasma">Plasma</option>
                  <option value="double_red_cells">Double red cells</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="don-fac" className="mb-1 block text-[13px] font-semibold">
                Hospital or blood bank name
              </label>
              <input
                id="don-fac"
                required
                value={donFacility}
                onChange={(e) => setDonFacility(e.target.value)}
                className="bc-input"
                placeholder="e.g. District Hospital Blood Centre"
              />
            </div>
            <div>
              <label htmlFor="don-loc" className="mb-1 block text-[13px] font-semibold">
                Location
              </label>
              <input
                id="don-loc"
                required
                value={donLocation}
                onChange={(e) => setDonLocation(e.target.value)}
                className="bc-input"
                placeholder="City / district, Karnataka"
              />
            </div>
            {donMessage && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
                <span>{donMessage}</span>
              </div>
            )}
            {donError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] font-semibold text-[#B91C1C]"
              >
                {donError}
              </div>
            )}
            <button type="submit" disabled={donBusy || busy} className="bc-btn-primary !min-h-[44px]">
              {donBusy ? "Submitting…" : "Submit for verification"}
            </button>
          </form>

          <div className="bc-card bg-white p-5 space-y-3">
            <h3 className="text-[17px] font-bold text-[#19283E]">
              Submitted donation records ({donations.length})
            </h3>
            {donations.length === 0 ? (
              <p className="text-[14px] text-[#526074]">No records submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {donations.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F0EDE8] p-3"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[#19283E]">
                        {d.facilityName}
                      </p>
                      <p className="text-[12px] text-[#526074]">
                        {formatDateOnly(d.donationDate)} •{" "}
                        {d.donationType.replace(/_/g, " ")}
                      </p>
                    </div>
                    <StatusBadge
                      variant={
                        d.status === "verified"
                          ? "verified"
                          : d.status === "rejected"
                            ? "unavailable"
                            : "pending"
                      }
                      label={d.status.replace(/_/g, " ")}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
