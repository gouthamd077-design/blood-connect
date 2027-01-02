"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  FlaskConical,
  Heart,
  MapPin,
  Share2,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { haversineKm } from "@/lib/domain/blood";

type Urgency = "Critical" | "Urgent" | "Scheduled";

interface DemoBloodRequest {
  id: string;
  patientFirstName: string;
  bloodGroup: string;
  component: string;
  urgency: Urgency;
  postedAgo: string;
  hospitalName: string;
  locationLabel: string;
  city: string;
  lat: number;
  lng: number;
  unitsDonated: number;
  unitsRequired: number;
  verificationStatus: string;
}

const LOCATION_CENTRES: Array<{ key: string; label: string; lat: number; lng: number }> = [
  { key: "Mandya", label: "Mandya", lat: 12.5218, lng: 76.8951 },
  { key: "Srirangapatna", label: "Srirangapatna", lat: 12.4237, lng: 76.6829 },
  { key: "Mysuru", label: "Mysuru", lat: 12.2958, lng: 76.6394 },
  { key: "Maddur", label: "Maddur", lat: 12.5844, lng: 77.0439 },
];

const DEMO_REQUESTS: DemoBloodRequest[] = [
  {
    id: "DEMO-BC-101",
    patientFirstName: "Ramesh",
    bloodGroup: "O-",
    component: "Packed Red Blood Cells (PRBC)",
    urgency: "Critical",
    postedAgo: "12 mins ago",
    hospitalName: "Mandya City Demo Hospital",
    locationLabel: "Mandya, Karnataka",
    city: "Mandya",
    lat: 12.5262,
    lng: 76.8994,
    unitsDonated: 1,
    unitsRequired: 3,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-102",
    patientFirstName: "Kavya",
    bloodGroup: "A+",
    component: "Random Donor Platelets (RDP)",
    urgency: "Critical",
    postedAgo: "28 mins ago",
    hospitalName: "Srirangapatna Demo General Hospital",
    locationLabel: "Srirangapatna, Mandya",
    city: "Srirangapatna",
    lat: 12.4259,
    lng: 76.6871,
    unitsDonated: 2,
    unitsRequired: 4,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-103",
    patientFirstName: "Mahesh",
    bloodGroup: "B+",
    component: "Whole Blood",
    urgency: "Urgent",
    postedAgo: "45 mins ago",
    hospitalName: "Mysuru Demo Medical Centre",
    locationLabel: "Mysuru, Karnataka",
    city: "Mysuru",
    lat: 12.3046,
    lng: 76.6512,
    unitsDonated: 1,
    unitsRequired: 2,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-104",
    patientFirstName: "Lakshmi",
    bloodGroup: "AB+",
    component: "Fresh Frozen Plasma (FFP)",
    urgency: "Urgent",
    postedAgo: "1 hour ago",
    hospitalName: "Maddur Demo Community Hospital",
    locationLabel: "Maddur, Mandya",
    city: "Maddur",
    lat: 12.5861,
    lng: 77.0462,
    unitsDonated: 0,
    unitsRequired: 2,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-105",
    patientFirstName: "Harish",
    bloodGroup: "O+",
    component: "Single Donor Platelets (SDP)",
    urgency: "Critical",
    postedAgo: "18 mins ago",
    hospitalName: "Pandavapura Demo Care Hospital",
    locationLabel: "Pandavapura, Mandya",
    city: "Pandavapura",
    lat: 12.4956,
    lng: 76.6675,
    unitsDonated: 0,
    unitsRequired: 1,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-106",
    patientFirstName: "Divya",
    bloodGroup: "A-",
    component: "Packed Red Blood Cells (PRBC)",
    urgency: "Scheduled",
    postedAgo: "3 hours ago",
    hospitalName: "KR Pet Demo Taluk Hospital",
    locationLabel: "Krishnarajapet, Mandya",
    city: "Krishnarajapet",
    lat: 12.6584,
    lng: 76.4896,
    unitsDonated: 1,
    unitsRequired: 3,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-107",
    patientFirstName: "Sandeep",
    bloodGroup: "B-",
    component: "Cryoprecipitate",
    urgency: "Urgent",
    postedAgo: "2 hours ago",
    hospitalName: "Nanjangud Demo Multi-Speciality Hospital",
    locationLabel: "Nanjangud, Mysuru",
    city: "Nanjangud",
    lat: 12.1197,
    lng: 76.6801,
    unitsDonated: 1,
    unitsRequired: 4,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-108",
    patientFirstName: "Anusha",
    bloodGroup: "AB-",
    component: "Whole Blood",
    urgency: "Scheduled",
    postedAgo: "4 hours ago",
    hospitalName: "Malavalli Demo Health Centre",
    locationLabel: "Malavalli, Mandya",
    city: "Malavalli",
    lat: 12.3852,
    lng: 77.0589,
    unitsDonated: 1,
    unitsRequired: 2,
    verificationStatus: "Hospital Verified (Demo)",
  },
  {
    id: "DEMO-BC-109",
    patientFirstName: "Prakash",
    bloodGroup: "O+",
    component: "Fresh Frozen Plasma (FFP)",
    urgency: "Urgent",
    postedAgo: "52 mins ago",
    hospitalName: "Channapatna Demo District Hospital",
    locationLabel: "Channapatna, Ramanagara",
    city: "Channapatna",
    lat: 12.6518,
    lng: 77.2067,
    unitsDonated: 2,
    unitsRequired: 3,
    verificationStatus: "Hospital Verified (Demo)",
  },
];

const BLOOD_GROUP_OPTIONS = ["All", "A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const URGENCY_OPTIONS = ["All", "Critical", "Urgent", "Scheduled"];
const RADIUS_OPTIONS = [
  { label: "Any distance", value: 0 },
  { label: "Within 5 km", value: 5 },
  { label: "Within 10 km", value: 10 },
  { label: "Within 25 km", value: 25 },
  { label: "Within 50 km", value: 50 },
  { label: "Within 100 km", value: 100 },
];

function urgencyBadgeClass(urgency: Urgency): string {
  if (urgency === "Critical") {
    return "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]";
  }
  if (urgency === "Urgent") {
    return "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]";
  }
  return "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]";
}

export function DemoBloodRequestsSection() {
  const [bloodGroup, setBloodGroup] = useState("All");
  const [locationKey, setLocationKey] = useState("Mandya");
  const [urgency, setUrgency] = useState("All");
  const [radiusKm, setRadiusKm] = useState(0);

  const [acceptedIds, setAcceptedIds] = useState<Record<string, boolean>>({});
  const [activeModalReq, setActiveModalReq] = useState<DemoBloodRequest | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const centre = useMemo(
    () =>
      LOCATION_CENTRES.find((c) => c.key === locationKey) ?? LOCATION_CENTRES[0]!,
    [locationKey]
  );

  const filteredRequests = useMemo(() => {
    return DEMO_REQUESTS.map((req) => ({
      ...req,
      distanceKm: haversineKm(
        { lat: centre.lat, lng: centre.lng },
        { lat: req.lat, lng: req.lng }
      ),
    }))
      .filter((req) => (bloodGroup === "All" ? true : req.bloodGroup === bloodGroup))
      .filter((req) => (urgency === "All" ? true : req.urgency === urgency))
      .filter((req) => (radiusKm > 0 ? req.distanceKm <= radiusKm : true))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [bloodGroup, urgency, radiusKm, centre]);

  function showToast(message: string) {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === message ? null : curr));
    }, 4000);
  }

  function handleConfirmDonate() {
    if (!activeModalReq) return;
    setAcceptedIds((prev) => ({ ...prev, [activeModalReq.id]: true }));
    setActiveModalReq(null);
    showToast("Your willingness to donate has been submitted");
  }

  async function handleShareDemo(req: DemoBloodRequest) {
    const text = `[DEMO DATA — NOT A REAL EMERGENCY] ${req.bloodGroup} (${req.component}) request ${req.id} for ${req.patientFirstName} at ${req.hospitalName}, ${req.locationLabel}.`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `BloodConnect Demo Alert ${req.id}`,
          text,
        });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast("Demo SOS alert text copied (no real alert sent).");
      }
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <section
      id="demo-blood-requests"
      aria-labelledby="demo-requests-heading"
      className="space-y-5 border-t border-dashed border-[#CBD5E1] pt-8"
    >
      {/* Clear Demo Data Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#92400E]">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Demo Data
            </span>
            <h2
              id="demo-requests-heading"
              className="text-[22px] font-extrabold tracking-[-0.02em] text-[#0F172A]"
            >
              Demo Blood Requests
            </h2>
          </div>
          <p className="text-[14px] text-[#64748B]">
            Fictional sample requests around Mandya, Srirangapatna, Mysuru, and
            nearby towns to preview the donor response workflow. Completely
            separate from live database requests—no real calls or notifications
            are sent.
          </p>
        </div>
        <span className="rounded-full bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-bold text-[#475569]">
          Showing {filteredRequests.length} of {DEMO_REQUESTS.length} demo requests
        </span>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="demo-filter-bg"
              className="mb-1 block text-[12px] font-bold text-[#475569]"
            >
              Blood Group
            </label>
            <select
              id="demo-filter-bg"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="bc-input !min-h-[42px] !text-[14px]"
            >
              {BLOOD_GROUP_OPTIONS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg === "All" ? "All blood groups" : bg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="demo-filter-loc"
              className="mb-1 block text-[12px] font-bold text-[#475569]"
            >
              Your Location (Demo Centre)
            </label>
            <select
              id="demo-filter-loc"
              value={locationKey}
              onChange={(e) => setLocationKey(e.target.value)}
              className="bc-input !min-h-[42px] !text-[14px]"
            >
              {LOCATION_CENTRES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="demo-filter-urgency"
              className="mb-1 block text-[12px] font-bold text-[#475569]"
            >
              Urgency
            </label>
            <select
              id="demo-filter-urgency"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              className="bc-input !min-h-[42px] !text-[14px]"
            >
              {URGENCY_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u === "All" ? "All urgencies" : u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="demo-filter-radius"
              className="mb-1 block text-[12px] font-bold text-[#475569]"
            >
              Search Radius
            </label>
            <select
              id="demo-filter-radius"
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="bc-input !min-h-[42px] !text-[14px]"
            >
              {RADIUS_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Toast confirmation banner */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[14px] font-semibold text-[#166534] shadow-sm"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-[#166534] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Request Cards */}
      {filteredRequests.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-sm">
          <p className="text-[15px] font-bold text-[#0F172A]">
            No demo requests match those filters.
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Try increasing the search radius or resetting the blood group filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setBloodGroup("All");
              setUrgency("All");
              setRadiusKm(0);
            }}
            className="mt-4 inline-flex min-h-[38px] items-center rounded-xl border border-[#CBD5E1] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((req) => {
            const accepted = Boolean(acceptedIds[req.id]);
            const pct = Math.min(
              100,
              Math.round((req.unitsDonated / Math.max(1, req.unitsRequired)) * 100)
            );
            return (
              <article
                key={req.id}
                className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:flex-row sm:items-center sm:p-5"
              >
                {/* Left: Red Blood Group Badge + Component */}
                <div className="flex shrink-0 items-center gap-3 sm:w-[138px] sm:flex-col sm:items-center sm:gap-2 sm:border-r sm:border-[#F1F5F9] sm:pr-4 sm:text-center">
                  <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#DC2626] text-[22px] font-extrabold text-white shadow-sm">
                    {req.bloodGroup}
                  </span>
                  <span className="text-[12px] font-bold leading-snug text-[#475569]">
                    {req.component}
                  </span>
                </div>

                {/* Middle: Patient, Hospital, Location, Progress */}
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-bold text-[#334155]">
                      {req.id}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em] ${urgencyBadgeClass(
                        req.urgency
                      )}`}
                    >
                      {req.urgency}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                      Demo Data
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      {req.verificationStatus}
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {req.postedAgo}
                    </span>
                  </div>

                  <div className="grid gap-1 text-[14px] text-[#334155] sm:grid-cols-2">
                    <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                      <User className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                      Patient: {req.patientFirstName}
                    </p>
                    <p className="flex items-center gap-1.5 font-medium">
                      <Building2 className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                      <span className="truncate">{req.hospitalName}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-[13px] text-[#64748B] sm:col-span-2">
                      <MapPin className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                      <span>{req.locationLabel}</span>
                      <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                        {req.distanceKm.toFixed(1)} km from {centre.label}
                      </span>
                    </p>
                  </div>

                  {/* Units Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[12px] font-semibold">
                      <span className="text-[#475569]">Donation Progress (Demo)</span>
                      <span className="text-[#0F172A]">
                        {req.unitsDonated} / {req.unitsRequired} Units Donated
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#DC2626] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Right: Action Buttons */}
                <div className="flex shrink-0 flex-row gap-2 sm:w-[176px] sm:flex-col">
                  <button
                    type="button"
                    disabled={accepted}
                    onClick={() => setActiveModalReq(req)}
                    className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition-colors ${
                      accepted
                        ? "bg-[#16A34A] text-white cursor-default"
                        : "bg-[#DC2626] text-white hover:bg-[#B91C1C] cursor-pointer"
                    }`}
                  >
                    {accepted ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Request Accepted
                      </>
                    ) : (
                      <>
                        <Heart className="h-4 w-4" aria-hidden="true" />
                        I Can Donate
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareDemo(req)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <Share2 className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                    Share SOS Alert
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Confirmation Popup (Demo Only) */}
      {activeModalReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                  Demo Simulation
                </span>
                <h3
                  id="demo-confirm-title"
                  className="mt-2 text-[20px] font-extrabold text-[#0F172A]"
                >
                  Confirm Willingness to Donate
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalReq(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close popup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[13px] text-[#334155] space-y-1">
              <p>
                <strong>Request ID:</strong> {activeModalReq.id}
              </p>
              <p>
                <strong>Patient:</strong> {activeModalReq.patientFirstName} ({activeModalReq.bloodGroup})
              </p>
              <p>
                <strong>Component:</strong> {activeModalReq.component}
              </p>
              <p>
                <strong>Hospital:</strong> {activeModalReq.hospitalName}
              </p>
            </div>

            <p className="text-[13px] text-[#64748B]">
              This is a <strong>Demo Data</strong> preview. Confirming updates
              only this demo card on your screen—no real call, SMS, or database
              notification will be sent.
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setActiveModalReq(null)}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDonate}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-xl bg-[#DC2626] px-4 text-[13px] font-bold text-white hover:bg-[#B91C1C] cursor-pointer"
              >
                Confirm Donation
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
