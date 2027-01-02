"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crosshair,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  KARNATAKA_DISTRICTS,
  formatBloodGroup,
} from "@/lib/domain/blood";
import { useLiveSync } from "@/lib/hooks/useLiveSync";
import { formatRelativeTime } from "@/lib/format";
import type { BloodGroup } from "@/lib/types";

interface LiveRequestItem {
  id: string;
  bloodGroup: BloodGroup;
  bloodGroupUnknown: boolean;
  bloodComponent: string;
  bloodComponentLabel: string;
  urgency: string;
  hospitalName: string;
  locality: string;
  district: string;
  state: string;
  hospitalVerified: boolean;
  hospitalVerifiedByName: string | null;
  unitsRequired: number;
  unitsDonated: number;
  acceptedCount: number;
  neededByDate: string;
  createdAt: string;
  distanceKm: number | null;
  isOwnRequest: boolean;
  myResponseStatus: string | null;
  authorisedContact: { name: string; phone: string } | null;
}

function urgencyBadge(u: string) {
  const k = u.toLowerCase();
  if (k === "critical" || k === "emergency") {
    return { label: "Critical", cls: "bg-[#991B1B] text-white" };
  }
  if (k === "urgent") {
    return { label: "Urgent", cls: "bg-[#FEE2E2] text-[#B91C1C]" };
  }
  return { label: "Scheduled", cls: "bg-[#EFF6FF] text-[#1D4ED8]" };
}

export function LiveBloodRequestsClient({
  isSignedIn,
  hasDonorProfile,
  passedEligibility,
}: {
  isSignedIn: boolean;
  hasDonorProfile: boolean;
  passedEligibility: boolean;
}) {
  const [requests, setRequests] = useState<LiveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [group, setGroup] = useState("");
  const [component, setComponent] = useState("");
  const [stateName, setStateName] = useState("");
  const [district, setDistrict] = useState("");
  const [radius, setRadius] = useState("");
  const [urgency, setUrgency] = useState("");
  const [sort, setSort] = useState<"nearest" | "recent">("nearest");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  // Pledge confirmation modal
  const [pledgeTarget, setPledgeTarget] = useState<LiveRequestItem | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [pledgeBusy, setPledgeBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 4500);
  }, []);

  const fetchLive = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (group) qs.set("group", group);
        if (component) qs.set("component", component);
        if (stateName) qs.set("state", stateName);
        if (district) qs.set("district", district);
        if (radius) qs.set("radius", radius);
        if (urgency) qs.set("urgency", urgency);
        qs.set("sort", sort);
        if (coords) {
          qs.set("lat", String(coords.lat));
          qs.set("lng", String(coords.lng));
        }
        const res = await fetch(`/api/requests/live?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          error?: string;
          requests?: LiveRequestItem[];
        };
        if (!res.ok) throw new Error(data.error ?? "Failed to load live requests.");
        setRequests(data.requests ?? []);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Network error loading requests.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [group, component, stateName, district, radius, urgency, sort, coords]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchLive(false);
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchLive]);

  useLiveSync(["requests", "responses"], () => {
    void fetchLive(true);
  });

  function useCurrentLocation() {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setError("Geolocation is not supported by this browser.");
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGpsBusy(false);
        showToast("Updated live distance calculation from your current location.");
      },
      () => {
        setGpsBusy(false);
        setError("Could not detect GPS location. Use the district filter instead.");
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }

  async function shareSos(req: LiveRequestItem) {
    const text = `SOS Blood Request (${req.id}): ${req.bloodGroupUnknown ? "TBD" : formatBloodGroup(req.bloodGroup)} ${req.bloodComponentLabel} needed at ${req.hospitalName}, ${req.locality}. Urgency: ${req.urgency}. Help via BloodConnect: ${window.location.origin}/donate#nearby-requests`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `SOS Blood Request ${req.id}`, text });
      } else {
        await navigator.clipboard.writeText(text);
        showToast("SOS alert copied — ready to share.");
      }
    } catch {
      // User dismissed share dialog
    }
  }

  async function confirmPledge() {
    if (!pledgeTarget || !consentChecked) return;
    setPledgeBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${pledgeTarget.id}/pledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consentToShareContact: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        needsDonorRegistration?: boolean;
        needsEligibility?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not confirm donation offer.");
        setPledgeTarget(null);
        return;
      }
      showToast(`Thank you! Requester notified for ${pledgeTarget.id}. Consented contact details are unlocked.`);
      setPledgeTarget(null);
      setConsentChecked(false);
      await fetchLive(true);
    } catch {
      setError("Network error while confirming donation.");
    } finally {
      setPledgeBusy(false);
    }
  }

  return (
    <section id="nearby-requests" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[22px] font-extrabold text-[#0F172A]">
            Live Hospital-Verified Blood Requests
          </h2>
          <p className="text-[13px] text-[#64748B]">
            Real active requests from the shared database — updates automatically.
            Progress bar advances only after hospital confirms actual donation.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-3 py-1 text-[11px] font-bold text-[#166534]">
          <span className="h-2 w-2 rounded-full bg-[#16A34A] animate-pulse" />
          Live Sync Active
        </span>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 shadow-xs">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Filter by blood group"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {formatBloodGroup(bg)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by blood component"
            value={component}
            onChange={(e) => setComponent(e.target.value)}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="">All Blood Components</option>
            {BLOOD_COMPONENTS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by urgency"
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="">All Urgency Levels</option>
            <option value="critical">Critical</option>
            <option value="urgent">Urgent</option>
            <option value="scheduled">Scheduled</option>
          </select>

          <select
            aria-label="Sort requests"
            value={sort}
            onChange={(e) => setSort(e.target.value as "nearest" | "recent")}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="nearest">Nearest First</option>
            <option value="recent">Most Recent</option>
          </select>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <input
            aria-label="Filter by state"
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            placeholder="State (e.g. Karnataka)"
            className="bc-input !min-h-[40px] !text-[13px]"
          />
          <select
            aria-label="Filter by district"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="">All Districts</option>
            {KARNATAKA_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by search radius"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
            className="bc-input !min-h-[40px] !text-[13px]"
          >
            <option value="">Any Radius</option>
            {[5, 10, 25, 50, 100].map((km) => (
              <option key={km} value={String(km)}>
                Within {km} km
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={gpsBusy}
            onClick={useCurrentLocation}
            className="bc-btn-neutral !min-h-[40px] !text-[13px]"
          >
            <Crosshair className="h-4 w-4 text-[#2563EB]" />
            {gpsBusy ? "Locating…" : coords ? "GPS Active" : "Use Current Location"}
          </button>
        </div>
      </div>

      {toast && (
        <p role="status" className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-[13px] font-semibold text-[#166534]">
          <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
          {toast}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-[13px] font-semibold text-[#991B1B]">
          <AlertCircle className="mr-1.5 inline h-4 w-4" />
          {error}
        </p>
      )}

      {/* Request Cards */}
      {loading ? (
        <div className="bc-card bg-white p-8 text-center text-[14px] text-[#64748B]">
          Loading live verified blood requests…
        </div>
      ) : requests.length === 0 ? (
        <div className="bc-card bg-white p-8 text-center space-y-2">
          <p className="text-[16px] font-bold text-[#0F172A]">
            No active hospital-verified blood requests match your filters right now.
          </p>
          <p className="text-[13px] text-[#64748B]">
            Completed, cancelled, expired, and pending requests are excluded automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const urg = urgencyBadge(req.urgency);
            const pct = Math.min(
              100,
              Math.round((req.unitsDonated / Math.max(1, req.unitsRequired)) * 100)
            );
            const isAccepted =
              req.myResponseStatus === "accepted" ||
              req.myResponseStatus === "on_the_way";

            return (
              <article
                key={req.id}
                className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition-shadow hover:shadow-md md:flex-row md:items-center md:justify-between md:p-5"
              >
                {/* Left: Red Blood Group Badge + Component */}
                <div className="flex items-start gap-4 md:items-center">
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#DC2626] px-2 py-3 text-center text-white shadow-sm">
                    <span className="text-[22px] font-black leading-none">
                      {req.bloodGroupUnknown ? "?" : formatBloodGroup(req.bloodGroup)}
                    </span>
                    <span className="mt-1 line-clamp-2 text-[10px] font-bold leading-tight text-white/95">
                      {req.bloodComponentLabel.split(" (")[0]}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-[#64748B]">
                        {req.id}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${urg.cls}`}>
                        {urg.label}
                      </span>
                      {req.hospitalVerified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                          <ShieldCheck className="h-3 w-3" />
                          Hospital Verified
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                        <Clock className="h-3 w-3" />
                        {formatRelativeTime(req.createdAt)}
                      </span>
                    </div>

                    <h3 className="text-[17px] font-extrabold text-[#0F172A]">
                      {req.hospitalName}
                    </h3>
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#475569]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                      <span>
                        {req.locality}, {req.district}, {req.state}
                      </span>
                      {req.distanceKm !== null && (
                        <span className="font-bold text-[#0F172A]">
                          · {req.distanceKm} km away
                        </span>
                      )}
                    </p>

                    {/* Units Donated / Required Progress Bar */}
                    <div className="max-w-sm pt-1">
                      <div className="mb-1 flex justify-between text-[11px] font-bold text-[#334155]">
                        <span>
                          {req.unitsDonated} / {req.unitsRequired} unit(s) confirmed donated
                        </span>
                        <span className="text-[#64748B]">
                          {req.acceptedCount} offered
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        <div
                          className="h-full rounded-full bg-[#16A34A] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Authorised two-way contact unlocked after consent */}
                    {isAccepted && req.authorisedContact && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        <a
                          href={`tel:${req.authorisedContact.phone.replace(/[^+\d]/g, "")}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[12px] font-bold text-[#166534]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call ({req.authorisedContact.phone})
                        </a>
                        <a
                          href={`https://wa.me/${req.authorisedContact.phone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#86EFAC] bg-white px-2.5 py-1 text-[12px] font-bold text-[#047857]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Action Buttons */}
                <div className="flex shrink-0 flex-wrap gap-2 md:flex-col md:items-stretch md:min-w-[168px]">
                  <button
                    type="button"
                    onClick={() => void shareSos(req)}
                    className="bc-btn-neutral !min-h-[40px] !px-3.5 !text-[12px]"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share SOS Alert
                  </button>

                  {req.isOwnRequest ? (
                    <Link
                      href={`/requests/${req.id}`}
                      className="bc-btn-secondary !min-h-[40px] !px-3.5 !text-[12px] text-center"
                    >
                      Your Request
                    </Link>
                  ) : isAccepted ? (
                    <Link
                      href={`/requests/${req.id}`}
                      className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[40px] !px-3.5 !text-[12px] text-center"
                    >
                      Accepted — Track
                    </Link>
                  ) : !isSignedIn ? (
                    <Link
                      href="/login?next=/donate"
                      className="bc-btn-primary !min-h-[40px] !px-3.5 !text-[12px] text-center"
                    >
                      <Heart className="h-3.5 w-3.5" />
                      I Can Donate
                    </Link>
                  ) : !passedEligibility ? (
                    <Link
                      href="/eligibility"
                      className="bc-btn-primary !min-h-[40px] !px-3.5 !text-[12px] text-center"
                    >
                      <Heart className="h-3.5 w-3.5" />
                      I Can Donate
                    </Link>
                  ) : !hasDonorProfile ? (
                    <Link
                      href="/donate/register"
                      className="bc-btn-primary !min-h-[40px] !px-3.5 !text-[12px] text-center"
                    >
                      <Heart className="h-3.5 w-3.5" />
                      I Can Donate
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPledgeTarget(req);
                        setConsentChecked(false);
                      }}
                      className="bc-btn-primary !min-h-[40px] !px-3.5 !text-[12px]"
                    >
                      <Heart className="h-3.5 w-3.5" />
                      I Can Donate
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Donation Confirmation & Consent Modal */}
      {pledgeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setPledgeTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h3 className="text-[19px] font-extrabold text-[#0F172A]">
                Confirm Donation Offer
              </h3>
              <button
                type="button"
                onClick={() => setPledgeTarget(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[14px] text-[#475569]">
              You are offering to donate{" "}
              <strong>{formatBloodGroup(pledgeTarget.bloodGroup)}</strong> (
              {pledgeTarget.bloodComponentLabel}) at{" "}
              <strong>{pledgeTarget.hospitalName}</strong> ({pledgeTarget.id}).
            </p>
            <label className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#DC2626]"
              />
              <span>
                I consent to share my contact details with the requester and
                hospital while this request stays active.
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPledgeTarget(null)}
                className="bc-btn-neutral !min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!consentChecked || pledgeBusy}
                onClick={() => void confirmPledge()}
                className="bc-btn-primary !min-h-[40px]"
              >
                {pledgeBusy ? "Sending…" : "Confirm I Can Donate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
