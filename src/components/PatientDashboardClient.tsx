"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  MapPin,
  Plus,
} from "lucide-react";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  MANDYA_LOCALITIES,
  formatBloodGroup,
} from "@/lib/domain/blood";
import type { BloodRequest, GeoPoint } from "@/lib/types";
import { MandyaMap } from "./MandyaMap";
import { StatusBadge, requestStatusToBadge } from "./StatusBadge";
import { formatDateOnly, formatRelativeTime } from "@/lib/format";

type EnrichedRequest = BloodRequest & {
  counts: { invited: number; accepted: number; declined: number };
};

interface HospitalOption {
  id: string;
  name: string;
  locality: string;
  lat: number;
  lng: number;
}

export function PatientDashboardClient({
  defaultName,
  initialRequests,
  hospitals,
}: {
  defaultName: string;
  initialRequests: EnrichedRequest[];
  hospitals: HospitalOption[];
}) {
  const router = useRouter();
  const [requests, setRequests] = useState<EnrichedRequest[]>(initialRequests);
  const [showForm, setShowForm] = useState(initialRequests.length === 0);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [requesterName, setRequesterName] = useState(defaultName);
  const [contactPhone, setContactPhone] = useState("+91 ");
  const [hospitalInstitutionId, setHospitalInstitutionId] = useState(
    hospitals[0]?.id ?? ""
  );
  const [hospitalName, setHospitalName] = useState(hospitals[0]?.name ?? "");
  const [locality, setLocality] = useState(
    hospitals[0]?.locality ?? "Mandya City"
  );
  const [pin, setPin] = useState<GeoPoint>(
    hospitals[0]
      ? { lat: hospitals[0].lat, lng: hospitals[0].lng }
      : MANDYA_CENTER
  );
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [unitsRequested, setUnitsRequested] = useState(1);
  const [neededByDate, setNeededByDate] = useState(todayStr);
  const [urgency, setUrgency] = useState<"routine" | "urgent" | "emergency">(
    "urgent"
  );
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<{
    id: string;
    reason: string;
  } | null>(null);

  async function refresh() {
    const res = await fetch("/api/requests", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { requests: EnrichedRequest[] };
      setRequests(data.requests);
    }
  }

  function selectHospital(id: string) {
    setHospitalInstitutionId(id);
    const match = hospitals.find((h) => h.id === id);
    if (match) {
      setHospitalName(match.name);
      setLocality(match.locality);
      setPin({ lat: match.lat, lng: match.lng });
    }
  }

  async function submitRequest(requestDuplicateReview = false) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    if (!requestDuplicateReview) setDuplicateInfo(null);

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requesterName,
          contactPhone,
          hospitalName,
          hospitalInstitutionId: hospitalInstitutionId || undefined,
          locality,
          lat: pin.lat,
          lng: pin.lng,
          bloodGroup,
          unitsRequested: Number(unitsRequested),
          neededByDate,
          urgency,
          notes: notes || undefined,
          idempotencyKey,
          requestDuplicateReview,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        duplicateDetected?: boolean;
        existingRequest?: { id: string };
        reason?: string;
        request?: BloodRequest;
      };

      if (res.status === 409 && data.duplicateDetected && data.existingRequest) {
        setDuplicateInfo({
          id: data.existingRequest.id,
          reason:
            data.reason ?? "A similar active request already exists.",
        });
        return;
      }

      if (!res.ok || !data.request) {
        setError(data.error ?? "Could not create request. Check your entries.");
        return;
      }

      // Fresh idempotency key for next distinct request
      setIdempotencyKey(
        `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      );
      setDuplicateInfo(null);
      setNotes("");
      setShowForm(false);
      await refresh();
      router.push(`/requests/${data.request.id}`);
    } catch {
      setError("Could not reach the server. Please retry — no duplicate will be created.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeRequests = requests.filter(
    (r) =>
      r.status === "pending_review" ||
      r.status === "matching" ||
      r.status === "in_progress"
  );
  const historyRequests = requests.filter(
    (r) =>
      r.status === "fulfilled" ||
      r.status === "cancelled" ||
      r.status === "expired"
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[34px]">
            Your blood requests
          </h1>
          <p className="mt-1 text-[15px] text-[#526074]">
            Raise one structured request, track live donor responses, and view
            nearby stock timestamps.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="bc-btn-primary"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showForm ? "Close request form" : "New blood request"}
        </button>
      </div>

      {/* Create Request Form */}
      {showForm && (
        <section className="bc-card-elevated bg-white p-6 md:p-8 space-y-5">
          <div>
            <h2 className="text-[20px] font-bold text-[#19283E]">
              Create a tracked request
            </h2>
            <p className="mt-1 text-[14px] text-[#526074]">
              Validated on the server and checked for suspected duplicates
              before matching begins at 5 km.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitRequest(false);
            }}
            className="space-y-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-name" className="mb-1.5 block text-[14px] font-semibold">
                  Requester name
                </label>
                <input
                  id="req-name"
                  required
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  className="bc-input"
                />
              </div>
              <div>
                <label htmlFor="req-phone" className="mb-1.5 block text-[14px] font-semibold">
                  Contact number
                </label>
                <input
                  id="req-phone"
                  required
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="bc-input"
                  placeholder="+91 90000 00000"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="req-bg" className="mb-1.5 block text-[14px] font-semibold">
                  Blood group
                </label>
                <select
                  id="req-bg"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="bc-input"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {formatBloodGroup(bg)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="req-units" className="mb-1.5 block text-[14px] font-semibold">
                  Units needed
                </label>
                <input
                  id="req-units"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={unitsRequested}
                  onChange={(e) => setUnitsRequested(Number(e.target.value))}
                  className="bc-input"
                />
              </div>
              <div>
                <label htmlFor="req-date" className="mb-1.5 block text-[14px] font-semibold">
                  Needed by date
                </label>
                <input
                  id="req-date"
                  type="date"
                  min={todayStr}
                  required
                  value={neededByDate}
                  onChange={(e) => setNeededByDate(e.target.value)}
                  className="bc-input"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-hosp-select" className="mb-1.5 block text-[14px] font-semibold">
                  Verified hospital (optional quick pick)
                </label>
                <select
                  id="req-hosp-select"
                  value={hospitalInstitutionId}
                  onChange={(e) => selectHospital(e.target.value)}
                  className="bc-input"
                >
                  <option value="">Enter another hospital below</option>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="req-urgency" className="mb-1.5 block text-[14px] font-semibold">
                  Urgency
                </label>
                <select
                  id="req-urgency"
                  value={urgency}
                  onChange={(e) =>
                    setUrgency(e.target.value as "routine" | "urgent" | "emergency")
                  }
                  className="bc-input"
                >
                  <option value="routine">Routine / scheduled</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-hosp-name" className="mb-1.5 block text-[14px] font-semibold">
                  Hospital name
                </label>
                <input
                  id="req-hosp-name"
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  className="bc-input"
                  placeholder="Hospital or blood centre name"
                />
              </div>
              <div>
                <label htmlFor="req-locality" className="mb-1.5 block text-[14px] font-semibold">
                  Locality
                </label>
                <select
                  id="req-locality"
                  value={locality}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLocality(val);
                    const match = MANDYA_LOCALITIES.find((l) => l.name === val);
                    if (match) setPin({ lat: match.lat, lng: match.lng });
                  }}
                  className="bc-input"
                >
                  {MANDYA_LOCALITIES.map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[14px] font-semibold text-[#19283E]">
                Confirm hospital map pin
              </p>
              <MandyaMap
                pickerMode
                center={pin}
                selectedPin={pin}
                onSelectPin={setPin}
                heightClass="h-[240px]"
              />
            </div>

            <div>
              <label htmlFor="req-notes" className="mb-1.5 block text-[14px] font-semibold">
                Optional notes (avoid sensitive medical history)
              </label>
              <textarea
                id="req-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="bc-input py-2.5"
                placeholder="Ward / coordination instructions for hospital desk"
              />
            </div>

            {duplicateInfo && (
              <div
                role="alert"
                className="rounded-2xl border border-[#E8D2A3] bg-[#FDF2DC] p-4 space-y-3"
              >
                <p className="text-[14px] font-semibold text-[#734809]">
                  Possible duplicate detected: {duplicateInfo.reason}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/requests/${duplicateInfo.id}`}
                    className="bc-btn-primary !min-h-[42px] !text-[14px]"
                  >
                    Reopen existing request {duplicateInfo.id}
                  </Link>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitRequest(true)}
                    className="bc-btn-neutral !min-h-[42px] !text-[14px]"
                  >
                    Submit for admin emergency review
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#E5B8C0] bg-[#FCF6F5] px-3.5 py-2.5 text-[14px] font-medium text-[#751D29]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={submitting} className="bc-btn-primary">
              {submitting ? "Submitting & checking…" : "Submit blood request"}
            </button>
          </form>
        </section>
      )}

      {/* Active Requests */}
      <section className="space-y-4">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          Active requests ({activeRequests.length})
        </h2>
        {activeRequests.length === 0 ? (
          <div className="bc-card p-6 text-[15px] text-[#526074]">
            No active requests right now. Use &ldquo;New blood request&rdquo; if
            you need donor coordination alongside checking nearby stock.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeRequests.map((req) => {
              const badge = requestStatusToBadge(req.status);
              return (
                <article
                  key={req.id}
                  className="bc-card flex flex-col justify-between p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[12px] font-semibold text-[#526074]">
                          {req.id}
                        </p>
                        <h3 className="text-[18px] font-bold text-[#19283E]">
                          {req.hospitalName}
                        </h3>
                      </div>
                      <span className="rounded-xl bg-[#FAE8EC] px-3 py-1.5 text-[18px] font-extrabold text-[#BE2142]">
                        {formatBloodGroup(req.bloodGroup)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {req.urgency === "emergency" && (
                        <StatusBadge variant="emergency" label="Emergency" />
                      )}
                      <StatusBadge variant={badge.variant} label={badge.label} />
                      <StatusBadge
                        variant="neutral"
                        label={`${req.unitsRequested} unit(s) • ${req.currentRadiusKm} km`}
                      />
                    </div>

                    <p className="mt-3 flex items-center gap-1.5 text-[13px] text-[#526074]">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {req.locality} • Needed by {formatDateOnly(req.neededByDate)}
                      </span>
                    </p>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#F7F5F2] p-2.5 text-center text-[13px]">
                      <div>
                        <span className="block font-bold text-[#19283E]">
                          {req.counts.invited}
                        </span>
                        <span className="text-[11px] text-[#526074]">Invited</span>
                      </div>
                      <div>
                        <span className="block font-bold text-[#18834B]">
                          {req.counts.accepted}
                        </span>
                        <span className="text-[11px] text-[#526074]">Accepted</span>
                      </div>
                      <div>
                        <span className="block font-bold text-[#526074]">
                          {req.counts.declined}
                        </span>
                        <span className="text-[11px] text-[#526074]">Declined</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#F0EDE8] pt-3">
                    <span className="flex items-center gap-1 text-[12px] text-[#526074]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatRelativeTime(req.updatedAt)}
                    </span>
                    <Link
                      href={`/requests/${req.id}`}
                      className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#BE2142] hover:underline"
                    >
                      Track request
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Request History */}
      <section className="space-y-4">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          History ({historyRequests.length})
        </h2>
        {historyRequests.length === 0 ? (
          <p className="text-[14px] text-[#526074]">
            Closed, cancelled, or expired requests will appear here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {historyRequests.map((req) => {
              const badge = requestStatusToBadge(req.status);
              return (
                <Link
                  key={req.id}
                  href={`/requests/${req.id}`}
                  className="bc-card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-[#BE2142]"
                >
                  <div>
                    <p className="text-[14px] font-bold text-[#19283E]">
                      {req.id} • {formatBloodGroup(req.bloodGroup)} (
                      {req.unitsRequested} unit{req.unitsRequested === 1 ? "" : "s"})
                    </p>
                    <p className="text-[13px] text-[#526074]">
                      {req.hospitalName} • {formatDateOnly(req.neededByDate)}
                    </p>
                  </div>
                  <StatusBadge variant={badge.variant} label={badge.label} />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
