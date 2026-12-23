"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Droplet,
  Heart,
  Hospital,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  User,
  Users,
  X,
} from "lucide-react";
import { BLOOD_GROUPS, formatBloodGroup, haversineKm } from "@/lib/domain/blood";
import {
  DEMO_STORAGE_KEY,
  SIMPLE_BLOOD_COMPONENTS,
  createInitialDemoState,
  getBloodBanksWithinRadius,
  getComponentStockForBank,
  getDemoDonorInactiveReason,
  getDemoNowMs,
  getDemoRelativeDayLabel,
  getDonorsWithDistances,
  getSimpleComponentTitle,
  type DemoBloodBank,
  type DemoBloodBankWithDistance,
  type DemoDonor,
  type DemoDonorWithDistance,
  type DemoHospital,
  type DemoRole,
  type MandyaDemoState,
} from "@/lib/demo/mandya-demo";
import { SimpleBloodComponentCards } from "./SimpleBloodComponentCards";
import {
  MandyaDemoMap,
  type DemoMapFilter,
  type DemoSelectedEntity,
} from "./MandyaDemoMap";
import type { BloodGroup } from "@/lib/types";

type ActiveDialog =
  | null
  | { kind: "call"; title: string; subtitle: string; phone: string; targetType: "donor" | "blood_bank" | "hospital" }
  | { kind: "message"; title: string; targetType: "donor" | "blood_bank" | "hospital"; preset: string }
  | { kind: "profile"; donor: DemoDonor; distanceKm: number }
  | { kind: "directions"; title: string; address: string; lat: number; lng: number }
  | { kind: "stock"; bank: DemoBloodBank; distanceKm: number }
  | { kind: "update_location"; donor: DemoDonor };

const STEP_LABELS = [
  "Location",
  "Blood Group",
  "Component",
  "Requirement",
  "Verification",
  "Find Blood",
] as const;

export function MandyaDemoClient({
  initialRole,
  initialStep,
}: {
  initialRole?: DemoRole;
  initialStep?: 1 | 2 | 3 | 4 | 5 | 6;
}) {
  // Always initialize deterministically for SSR, then hydrate from localStorage asynchronously
  const [state, setState] = useState<MandyaDemoState>(() => {
    const base = createInitialDemoState();
    if (initialRole) base.activeRole = initialRole;
    if (initialStep) base.activeStep = initialStep;
    return base;
  });
  const [hydrated, setHydrated] = useState(false);
  const [mapFilter, setMapFilter] = useState<DemoMapFilter>("donors");
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [fullscreen, setFullscreen] = useState(false);
  const [selected, setSelected] = useState<DemoSelectedEntity>(null);
  const [dialog, setDialog] = useState<ActiveDialog>(null);
  const [messageDraft, setMessageDraft] = useState("");
  const [locationDraft, setLocationDraft] = useState("");
  const [activeBankViewId, setActiveBankViewId] = useState("demo_bank_central");
  const [toast, setToast] = useState<string | null>(null);

  // Hydrate saved demo state after mount (safe against React 19 lint & SSR mismatch)
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MandyaDemoState;
          if (parsed && Array.isArray(parsed.donors) && parsed.donors.length >= 32) {
            setState({
              ...parsed,
              activeRole: initialRole ?? parsed.activeRole,
              activeStep: initialStep ?? parsed.activeStep,
            });
          }
        }
      } catch {
        // Ignore corrupted demo cache
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [initialRole, initialStep]);

  // Persist demo state strictly to localStorage (never touches production Supabase DB)
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const demoNowMs = useMemo(() => getDemoNowMs(state), [state]);

  const centerHospital: DemoHospital = useMemo(
    () =>
      state.hospitals.find((h) => h.id === state.request.hospitalId) ??
      state.hospitals[0]!,
    [state.hospitals, state.request.hospitalId]
  );

  const selectedBloodGroup: BloodGroup = state.request.bloodGroup ?? "A+";

  // Dynamic Haversine-computed lists filtered by selected blood group & radius
  const donorsInRadius: DemoDonorWithDistance[] = useMemo(
    () =>
      getDonorsWithDistances(
        state.donors,
        centerHospital,
        state.radiusKm,
        demoNowMs,
        {
          bloodGroup: state.request.bloodGroupUnknown ? null : selectedBloodGroup,
          includeAcceptedOutsideRadius: false,
        }
      ),
    [
      state.donors,
      centerHospital,
      state.radiusKm,
      demoNowMs,
      state.request.bloodGroupUnknown,
      selectedBloodGroup,
    ]
  );

  const allDonorsWithDist: DemoDonorWithDistance[] = useMemo(
    () =>
      state.donors
        .map((donor) => {
          const distanceKm = Number(
            haversineKm(centerHospital.location, donor.location).toFixed(1)
          );
          const inactiveReason = getDemoDonorInactiveReason(donor, demoNowMs);
          return {
            donor,
            distanceKm,
            active: inactiveReason === null,
            inactiveReason,
          };
        })
        .sort((a, b) => a.distanceKm - b.distanceKm),
    [state.donors, centerHospital, demoNowMs]
  );

  const allBloodBanksWithDist: DemoBloodBankWithDistance[] = useMemo(
    () => getBloodBanksWithinRadius(state.bloodBanks, centerHospital, 999),
    [state.bloodBanks, centerHospital]
  );

  const bloodBanksInRadius: DemoBloodBankWithDistance[] = useMemo(
    () =>
      getBloodBanksWithinRadius(
        state.bloodBanks,
        centerHospital,
        state.radiusKm
      ),
    [state.bloodBanks, centerHospital, state.radiusKm]
  );

  const acceptedDonors = state.donors.filter(
    (d) => d.responseStatus === "accepted" || d.responseStatus === "on_the_way"
  );
  const unreadDonorNotifs = state.notifications.filter(
    (n) => n.toRole === "donor" && n.status === "unread"
  ).length;
  const unreadRequesterNotifs = state.notifications.filter(
    (n) => n.toRole === "requester" && n.status === "unread"
  ).length;
  const activeDonor =
    state.donors.find((d) => d.id === state.activeDonorId) ?? state.donors[0]!;
  const activeDonorNotifs = state.notifications.filter(
    (n) => n.toRole === "donor" && n.donorId === activeDonor.id
  );
  const declinedExists = state.donors.some((d) => d.responseStatus === "declined");
  const nextSuggestedDonor = donorsInRadius.find(
    (d) => d.donor.responseStatus === "none"
  );

  // Selected entity resolution for desktop side panel / mobile bottom sheet
  const selectedDonorEntry =
    selected?.type === "donor"
      ? allDonorsWithDist.find((x) => x.donor.id === selected.id) ?? null
      : null;
  const selectedBankEntry =
    selected?.type === "blood_bank"
      ? allBloodBanksWithDist.find((x) => x.bank.id === selected.id) ?? null
      : null;
  const selectedHospital =
    selected?.type === "hospital"
      ? state.hospitals.find((h) => h.id === selected.id) ?? null
      : null;
  const selectedCamp =
    selected?.type === "camp"
      ? state.camps.find((c) => c.id === selected.id) ?? null
      : null;

  function resetDemo() {
    const fresh = createInitialDemoState();
    setState(fresh);
    setSelected(null);
    setMapFilter("all");
    setDialog(null);
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast("Demo reset to original Mandya sample data (4 donors, 3 blood banks, 2 hospitals, 2 camps).");
  }

  function requestDonationFromDonor(donorEntry: DemoDonorWithDistance) {
    if (
      state.request.status !== "approved" &&
      state.request.status !== "donor_accepted" &&
      state.request.status !== "donor_on_the_way"
    ) {
      showToast("Approve the request first (Step 5: Simulate Hospital Approval) before notifying donors.");
      setState((prev) => ({ ...prev, activeStep: 5 }));
      return;
    }

    const { donor, distanceKm } = donorEntry;
    const notifId = `notif_${Date.now()}_${donor.id}`;

    setState((prev) => ({
      ...prev,
      activeDonorId: donor.id,
      donors: prev.donors.map((d) =>
        d.id === donor.id ? { ...d, responseStatus: "invited" } : d
      ),
      notifications: [
        {
          id: notifId,
          toRole: "donor",
          donorId: donor.id,
          title: "EMERGENCY BLOOD REQUEST",
          body: `A patient at ${centerHospital.name} requires ${prev.request.units} unit(s) of ${formatBloodGroup(selectedBloodGroup)} (${getSimpleComponentTitle(prev.request.component)}).`,
          bloodGroup: selectedBloodGroup,
          component: prev.request.component,
          hospitalName: centerHospital.name,
          distanceKm,
          urgency: prev.request.urgency,
          hospitalVerified: true,
          createdAt: new Date(demoNowMs).toISOString(),
          status: "unread",
        },
        ...prev.notifications,
      ],
    }));

    showToast(`Notification sent to ${donor.name}! Switch to Donor View to accept or decline.`);
  }

  function handleDonorResponse(
    donorId: string,
    notifId: string,
    decision: "accepted" | "declined" | "on_the_way"
  ) {
    const donor = state.donors.find((d) => d.id === donorId);
    if (!donor) return;
    const dist = Number(
      haversineKm(centerHospital.location, donor.location).toFixed(1)
    );

    setState((prev) => ({
      ...prev,
      donors: prev.donors.map((d) =>
        d.id === donorId ? { ...d, responseStatus: decision } : d
      ),
      notifications: [
        {
          id: `req_notif_${Date.now()}`,
          toRole: "requester",
          donorId,
          title:
            decision === "accepted"
              ? `${donor.name} accepted your blood request`
              : decision === "on_the_way"
                ? `${donor.name} is on the way to ${centerHospital.name}`
                : `${donor.name} declined the request`,
          body:
            decision === "accepted"
              ? `Map marker changed from GREEN to PURPLE. Coordinate directly with ${donor.name} through ${centerHospital.name}. Acceptance does NOT fulfill the request until the hospital confirms.`
              : decision === "on_the_way"
                ? `${donor.name} marked On My Way (~${dist} km away). No continuous GPS tracking is enabled.`
                : `Consider requesting the next available donor or expanding the search radius.`,
          bloodGroup: selectedBloodGroup,
          component: prev.request.component,
          hospitalName: centerHospital.name,
          distanceKm: dist,
          urgency: prev.request.urgency,
          hospitalVerified: true,
          createdAt: new Date(demoNowMs).toISOString(),
          status: "unread",
        },
        ...prev.notifications.map((n) =>
          n.id === notifId ? { ...n, status: decision } : n
        ),
      ],
      request: {
        ...prev.request,
        status:
          decision === "accepted"
            ? "donor_accepted"
            : decision === "on_the_way"
              ? "donor_on_the_way"
              : prev.request.status,
        acceptedDonorId:
          decision === "accepted" || decision === "on_the_way"
            ? donorId
            : prev.request.acceptedDonorId === donorId
              ? null
              : prev.request.acceptedDonorId,
      },
    }));

    if (decision === "accepted") {
      showToast(`${donor.name} accepted! Their marker is now PURPLE on the map.`);
    } else if (decision === "on_the_way") {
      showToast(`${donor.name} marked On My Way!`);
    } else {
      showToast(`${donor.name} declined. Requester notified to try another donor or expand radius.`);
    }
  }

  function requestStockConfirmation(bank: DemoBloodBank) {
    const units = getComponentStockForBank(
      bank,
      selectedBloodGroup,
      state.request.component
    );
    const resultStatus =
      bank.scenario === "out_of_stock" || units === 0
        ? "out_of_stock"
        : bank.scenario === "limited" || units < state.request.units
          ? "limited_stock"
          : "confirmed_available";

    const note =
      resultStatus === "out_of_stock"
        ? `Blood is currently unavailable here for ${formatBloodGroup(selectedBloodGroup)} ${getSimpleComponentTitle(state.request.component)}. Find nearby willing donors.`
        : resultStatus === "limited_stock"
          ? `Limited stock (${units} unit(s) reported). Confirm remaining units with nearby donors or another bank.`
          : `Demo stock confirmed: ${units} unit(s) of ${formatBloodGroup(selectedBloodGroup)} ${getSimpleComponentTitle(state.request.component)} available.`;

    setState((prev) => ({
      ...prev,
      bloodBanks: prev.bloodBanks.map((b) =>
        b.id === bank.id ? { ...b, lastConfirmationNote: note } : b
      ),
      stockRequests: [
        {
          id: `stk_${Date.now()}`,
          bloodBankId: bank.id,
          bloodBankName: bank.name,
          bloodGroup: selectedBloodGroup,
          component: prev.request.component,
          units: prev.request.units,
          status: resultStatus,
          note,
          createdAt: new Date(demoNowMs).toISOString(),
        },
        ...prev.stockRequests,
      ],
    }));

    showToast(note);
  }

  function selectHospitalAsCenter(hospital: DemoHospital) {
    setState((prev) => ({
      ...prev,
      request: { ...prev.request, hospitalId: hospital.id },
    }));
    setSelected({ type: "hospital", id: hospital.id });
    showToast(`Centered on ${hospital.name}. All distances recalculated via Haversine.`);
  }

  function toggleCampRegistration(campId: string) {
    setState((prev) => ({
      ...prev,
      camps: prev.camps.map((c) =>
        c.id === campId
          ? {
              ...c,
              registered: !c.registered,
              slotsAvailable: c.registered
                ? c.slotsAvailable + 1
                : Math.max(0, c.slotsAvailable - 1),
            }
          : c
      ),
    }));
    showToast("Demo camp registration updated.");
  }

  function setDonorAvailability(
    donorId: string,
    availability: DemoDonor["availability"]
  ) {
    setState((prev) => ({
      ...prev,
      donors: prev.donors.map((d) =>
        d.id === donorId
          ? {
              ...d,
              availability,
              confirmedAt: new Date(demoNowMs).toISOString(),
            }
          : d
      ),
    }));
    if (availability === "available") {
      showToast("Availability confirmed! Donor is active on the map.");
    } else if (availability === "recently_donated") {
      showToast("Marked as recently donated — hidden from active donor searches for safety.");
    } else {
      showToast("Marked currently unavailable — removed from active donor searches.");
    }
  }

  function simulateSevenDaysPassing() {
    setState((prev) => ({ ...prev, clockOffsetDays: prev.clockOffsetDays + 7 }));
    showToast("Simulated +7 days passing! Unconfirmed donors disappeared from active searches.");
  }

  function logSimulatedAction(
    targetName: string,
    targetType: "donor" | "blood_bank" | "hospital",
    kind: "call" | "message",
    text: string
  ) {
    setState((prev) => ({
      ...prev,
      messages: [
        {
          id: `msg_${Date.now()}`,
          targetName,
          targetType,
          kind,
          text,
          createdAt: new Date(demoNowMs).toISOString(),
        },
        ...prev.messages,
      ],
    }));
  }

  return (
    <div className="space-y-5">
      {/* DEMO MODE Banner & Controls */}
      <div className="rounded-3xl border border-[#FDBA74] bg-[linear-gradient(135deg,#FFF7ED_0%,#FFFFFF_55%,#FEF2F2_100%)] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EA580C] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Demo Mode · Fictional Mandya Data
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] border border-[#E2E8F0]">
                Separate from production Supabase records
              </span>
              {state.clockOffsetDays > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#7C3AED] px-2.5 py-1 text-[11px] font-bold text-white">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Demo Clock: +{state.clockOffsetDays} days
                </span>
              )}
            </div>
            <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-[#0F172A] sm:text-[30px]">
              Interactive Mandya BloodConnect Demo
            </h1>
            <p className="text-[14px] text-[#475569]">
              India · Karnataka · Mandya · {centerHospital.name} —{" "}
              <strong>{state.donors.length} fictional donors</strong> (4 for
              every blood group), 3 blood banks, 2 hospitals &amp; 2 donation
              camps with live Haversine radius search.
            </p>
          </div>

          <button
            type="button"
            onClick={resetDemo}
            className="bc-btn-neutral !min-h-[42px] !px-4 !text-[13px]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Demo
          </button>
        </div>

        {/* Demo Role Switcher */}
        <div
          role="tablist"
          aria-label="Demo role switcher"
          className="mt-4 flex flex-wrap gap-2 border-t border-[#FED7AA]/70 pt-4"
        >
          {(
            [
              { id: "requester", label: "Requester View", badge: unreadRequesterNotifs },
              { id: "donor", label: "Donor View", badge: unreadDonorNotifs },
              { id: "hospital", label: "Hospital View", badge: state.request.status === "pending_verification" ? 1 : 0 },
              { id: "blood_bank", label: "Blood Bank View", badge: state.stockRequests.filter((s) => s.status === "pending").length },
            ] as const
          ).map((tab) => {
            const active = state.activeRole === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() =>
                  setState((prev) => ({ ...prev, activeRole: tab.id }))
                }
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold transition-all ${
                  active
                    ? "bg-[#0F172A] text-white shadow-sm"
                    : "border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#DC2626] hover:text-[#DC2626]"
                }`}
              >
                {tab.label}
                {tab.badge > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-extrabold text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Toast */}
      {toast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] px-4 py-3 text-[13px] font-semibold text-[#166534] shadow-sm"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 hover:bg-[#DCFCE7]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* ROLE 1: REQUESTER VIEW (6-Step Sequence + Live Interactive Map)  */}
      {/* ================================================================ */}
      {state.activeRole === "requester" && (
        <div className="space-y-5">
          {/* 6-Step Progress Bar */}
          <nav
            aria-label="Request blood steps"
            className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white p-2.5"
          >
            <ol className="flex min-w-max gap-1.5">
              {STEP_LABELS.map((label, idx) => {
                const stepNum = (idx + 1) as 1 | 2 | 3 | 4 | 5 | 6;
                const active = state.activeStep === stepNum;
                const done = state.activeStep > stepNum;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, activeStep: stepNum }))
                      }
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold transition-colors ${
                        active
                          ? "bg-[#DC2626] text-white"
                          : done
                            ? "bg-[#F0FDF4] text-[#15803D]"
                            : "bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]"
                      }`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                          active
                            ? "bg-white/25 text-white"
                            : done
                              ? "bg-[#16A34A] text-white"
                              : "bg-[#E2E8F0] text-[#334155]"
                        }`}
                      >
                        {stepNum}
                      </span>
                      {label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* STEP 1 — Location */}
          {state.activeStep === 1 && (
            <section className="bc-card-elevated bg-white p-6 space-y-5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#DC2626]">
                  Step 1 of 6
                </p>
                <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                  Select Hospital &amp; Location
                </h2>
                <p className="text-[14px] text-[#64748B]">
                  Preselected to Mandya Demo Hospital. The selected hospital is
                  always the center of the search radius.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    State
                  </label>
                  <input
                    type="text"
                    value={state.request.state}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, state: e.target.value },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    District
                  </label>
                  <input
                    type="text"
                    value={state.request.district}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, district: e.target.value },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    City
                  </label>
                  <input
                    type="text"
                    value={state.request.city}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, city: e.target.value },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    Hospital
                  </label>
                  <select
                    value={state.request.hospitalId}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, hospitalId: e.target.value },
                      }))
                    }
                    className="bc-input"
                  >
                    {state.hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    selectHospitalAsCenter(state.hospitals[0]!);
                    showToast("Using Demo Mandya location: Mandya Demo Hospital (12.5218, 76.8951).");
                  }}
                  className="bc-btn-neutral !min-h-[42px] !text-[13px]"
                >
                  <Navigation className="h-4 w-4 text-[#DC2626]" />
                  Use Current Location (Demo Mandya)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      request: { ...prev.request, hospitalId: state.hospitals[1]!.id },
                    }))
                  }
                  className="bc-btn-neutral !min-h-[42px] !text-[13px]"
                >
                  <MapPin className="h-4 w-4" />
                  Switch to Maddur Hospital
                </button>
              </div>

              <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 2 }))}
                  className="bc-btn-primary"
                >
                  Next: Blood Group →
                </button>
              </div>
            </section>
          )}

          {/* STEP 2 — Blood Group */}
          {state.activeStep === 2 && (
            <section className="bc-card-elevated bg-white p-6 space-y-5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#DC2626]">
                  Step 2 of 6
                </p>
                <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                  Select Required Blood Group
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {BLOOD_GROUPS.map((bg) => {
                  const active =
                    !state.request.bloodGroupUnknown &&
                    state.request.bloodGroup === bg;
                  return (
                    <button
                      key={bg}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          request: {
                            ...prev.request,
                            bloodGroup: bg,
                            bloodGroupUnknown: false,
                          },
                        }))
                      }
                      className={`min-h-[68px] rounded-2xl border-2 text-[24px] font-extrabold transition-all ${
                        active
                          ? "border-[#DC2626] bg-[#DC2626] text-white shadow-md"
                          : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#DC2626]"
                      }`}
                    >
                      {formatBloodGroup(bg)}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={state.request.bloodGroupUnknown}
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    request: {
                      ...prev.request,
                      bloodGroupUnknown: true,
                    },
                  }))
                }
                className={`w-full rounded-2xl border-2 p-4 text-left text-[15px] font-bold transition-all ${
                  state.request.bloodGroupUnknown
                    ? "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD5E1]"
                }`}
              >
                I don&apos;t know my required blood group.
                <span className="mt-0.5 block text-[12px] font-normal text-[#64748B]">
                  The hospital blood centre will confirm the exact group before matching donors.
                </span>
              </button>

              <div className="flex justify-between border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 1 }))}
                  className="bc-btn-neutral"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 3 }))}
                  className="bc-btn-primary"
                >
                  Next: Blood Component →
                </button>
              </div>
            </section>
          )}

          {/* STEP 3 — Simple Blood Component Cards */}
          {state.activeStep === 3 && (
            <section className="bc-card-elevated bg-white p-6 space-y-5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#DC2626]">
                  Step 3 of 6
                </p>
                <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                  Select Blood Component
                </h2>
                <p className="text-[14px] text-[#64748B]">
                  Clear full names and plain-English descriptions. Tap{" "}
                  <strong>Learn More</strong> on any card to read more.
                </p>
              </div>

              <SimpleBloodComponentCards
                value={state.request.component}
                onChange={(component) =>
                  setState((prev) => ({
                    ...prev,
                    request: { ...prev.request, component },
                  }))
                }
              />

              <div className="flex justify-between border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 2 }))}
                  className="bc-btn-neutral"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 4 }))}
                  className="bc-btn-primary"
                >
                  Next: Requirement →
                </button>
              </div>
            </section>
          )}

          {/* STEP 4 — Enter Requirement */}
          {state.activeStep === 4 && (
            <section className="bc-card-elevated bg-white p-6 space-y-5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#DC2626]">
                  Step 4 of 6
                </p>
                <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                  Enter Requirement Details
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    Units required
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={state.request.units}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: {
                          ...prev.request,
                          units: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                        },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    Urgency
                  </label>
                  <select
                    value={state.request.urgency}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: {
                          ...prev.request,
                          urgency: e.target.value as MandyaDemoState["request"]["urgency"],
                        },
                      }))
                    }
                    className="bc-input"
                  >
                    <option value="Critical">Critical</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Scheduled">Scheduled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    Required date
                  </label>
                  <input
                    type="date"
                    value={state.request.neededDate}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, neededDate: e.target.value },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                    Required time
                  </label>
                  <input
                    type="time"
                    value={state.request.neededTime}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        request: { ...prev.request, neededTime: e.target.value },
                      }))
                    }
                    className="bc-input"
                  />
                </div>
              </div>

              <div className="max-w-md">
                <label className="mb-1 block text-[13px] font-semibold text-[#334155]">
                  Hospital reference number (optional)
                </label>
                <input
                  type="text"
                  value={state.request.hospitalRef}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      request: { ...prev.request, hospitalRef: e.target.value },
                    }))
                  }
                  placeholder="e.g., MDH-DEMO-2026-041"
                  className="bc-input"
                />
              </div>

              <div className="flex justify-between border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeStep: 3 }))}
                  className="bc-btn-neutral"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      activeStep: 5,
                      request: {
                        ...prev.request,
                        status: "pending_verification",
                      },
                    }));
                    showToast("Demo request submitted for simulated hospital verification.");
                  }}
                  className="bc-btn-primary"
                >
                  Submit for Verification →
                </button>
              </div>
            </section>
          )}

          {/* STEP 5 — Simulated Hospital Verification */}
          {state.activeStep === 5 && (
            <section className="bc-card-elevated bg-white p-6 space-y-5">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-[#DC2626]">
                  Step 5 of 6
                </p>
                <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                  Hospital Verification (Simulated in Demo Mode)
                </h2>
                <p className="text-[14px] text-[#64748B]">
                  In production mode, only authorised hospital staff can approve
                  requests. In Demo Mode, use the button below to simulate
                  approval immediately.
                </p>
              </div>

              <div className="grid gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-2 lg:grid-cols-4 text-[13px]">
                <div>
                  <p className="text-[#64748B]">Hospital</p>
                  <p className="font-bold text-[#0F172A]">{centerHospital.name}</p>
                </div>
                <div>
                  <p className="text-[#64748B]">Blood Group</p>
                  <p className="font-extrabold text-[#DC2626]">
                    {state.request.bloodGroupUnknown
                      ? "Hospital to confirm"
                      : formatBloodGroup(selectedBloodGroup)}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Component</p>
                  <p className="font-bold text-[#0F172A]">
                    {getSimpleComponentTitle(state.request.component)}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Units / Urgency</p>
                  <p className="font-bold text-[#0F172A]">
                    {state.request.units} unit(s) · {state.request.urgency}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      activeStep: 6,
                      request: { ...prev.request, status: "approved" },
                    }));
                    showToast("Hospital verification approved! Opening interactive Mandya donor map.");
                  }}
                  className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] hover:!bg-[#15803D]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Simulate Hospital Approval
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      activeRole: "hospital",
                    }))
                  }
                  className="bc-btn-neutral"
                >
                  Open Hospital View to Review
                </button>
              </div>
            </section>
          )}

          {/* STEP 6 — Interactive Map, Live Radius Search & Entity Cards */}
          {state.activeStep === 6 && (
            <div className="space-y-4">
              {/* Radius Search + Live KPIs + Filters */}
              <section className="bc-card-elevated bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {/* Radius Buttons + Slider */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] font-bold uppercase tracking-wide text-[#64748B]">
                        Blood Group:
                      </span>
                      {BLOOD_GROUPS.map((bg) => {
                        const activeBg =
                          !state.request.bloodGroupUnknown &&
                          selectedBloodGroup === bg;
                        return (
                          <button
                            key={bg}
                            type="button"
                            onClick={() => {
                              setState((prev) => ({
                                ...prev,
                                request: {
                                  ...prev.request,
                                  bloodGroup: bg,
                                  bloodGroupUnknown: false,
                                },
                              }));
                              setSelected(null);
                            }}
                            aria-pressed={activeBg}
                            className={`rounded-lg px-2.5 py-1 text-[12px] font-extrabold transition-all ${
                              activeBg
                                ? "bg-[#0F172A] text-white"
                                : "border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#DC2626]"
                            }`}
                          >
                            {formatBloodGroup(bg)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-bold uppercase tracking-wide text-[#64748B]">
                        Search Radius:
                      </span>
                      {[5, 10, 25].map((km) => (
                        <button
                          key={km}
                          type="button"
                          onClick={() =>
                            setState((prev) => ({ ...prev, radiusKm: km }))
                          }
                          aria-pressed={state.radiusKm === km}
                          className={`rounded-xl px-4 py-2 text-[13px] font-extrabold transition-all ${
                            state.radiusKm === km
                              ? "bg-[#DC2626] text-white shadow-sm"
                              : "border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#DC2626]"
                          }`}
                        >
                          {km} km
                        </button>
                      ))}
                      <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-1 text-[12px] font-bold text-[#B91C1C]">
                        Active: {state.radiusKm} km
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-semibold text-[#64748B]">
                        Slider:
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={30}
                        value={state.radiusKm}
                        aria-label="Adjust search radius in kilometres"
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            radiusKm: Number(e.target.value),
                          }))
                        }
                        className="w-48 accent-[#DC2626] sm:w-64"
                      />
                      <span className="text-[11px] font-bold text-[#334155]">
                        1–30 km
                      </span>
                    </div>
                  </div>

                  {/* Live Haversine Counts */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl bg-[#F0FDF4] px-3.5 py-2 text-center border border-[#BBF7D0]">
                      <p className="text-[20px] font-extrabold text-[#15803D]">
                        {donorsInRadius.length}
                      </p>
                      <p className="text-[11px] font-semibold text-[#166534]">
                        Available Donors
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#EFF6FF] px-3.5 py-2 text-center border border-[#BFDBFE]">
                      <p className="text-[20px] font-extrabold text-[#1D4ED8]">
                        {bloodBanksInRadius.length}
                      </p>
                      <p className="text-[11px] font-semibold text-[#1E40AF]">
                        Blood Banks
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F5F3FF] px-3.5 py-2 text-center border border-[#DDD6FE]">
                      <p className="text-[20px] font-extrabold text-[#6D28D9]">
                        {acceptedDonors.length}
                      </p>
                      <p className="text-[11px] font-semibold text-[#5B21B6]">
                        Accepted
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FEF2F2] px-3.5 py-2 text-center border border-[#FECACA]">
                      <p className="text-[15px] font-extrabold text-[#B91C1C]">
                        {formatBloodGroup(selectedBloodGroup)}
                      </p>
                      <p className="truncate text-[10px] font-semibold text-[#7F1D1D]">
                        {getSimpleComponentTitle(state.request.component)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Filters & View Mode Switch */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "donors", label: "Individual Donors" },
                        { id: "blood_banks", label: "Blood Banks" },
                        { id: "hospitals", label: "Hospitals" },
                        { id: "camps", label: "Donation Camps" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMapFilter(f.id)}
                        className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                          mapFilter === f.id
                            ? "bg-[#0F172A] text-white"
                            : "border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#0F172A]"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("map")}
                      className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ${
                        viewMode === "map"
                          ? "bg-[#FEF2F2] text-[#DC2626]"
                          : "text-[#64748B] hover:bg-[#F1F5F9]"
                      }`}
                    >
                      Map View
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ${
                        viewMode === "list"
                          ? "bg-[#FEF2F2] text-[#DC2626]"
                          : "text-[#64748B] hover:bg-[#F1F5F9]"
                      }`}
                    >
                      List View
                    </button>
                  </div>
                </div>
              </section>

              {/* Decline fallback banner */}
              {declinedExists && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-3 text-[13px] text-[#9A3412]">
                  <p>
                    <strong>A donor declined this request.</strong>{" "}
                    {nextSuggestedDonor
                      ? `Next available donor: ${nextSuggestedDonor.donor.name} (${nextSuggestedDonor.distanceKm} km away).`
                      : "Expand your search radius to reach more donors."}
                  </p>
                  <div className="flex gap-2">
                    {nextSuggestedDonor && (
                      <button
                        type="button"
                        onClick={() =>
                          requestDonationFromDonor(nextSuggestedDonor)
                        }
                        className="rounded-xl bg-[#EA580C] px-3 py-1.5 text-[12px] font-bold text-white"
                      >
                        Request {nextSuggestedDonor.donor.name}
                      </button>
                    )}
                    {state.radiusKm < 25 && (
                      <button
                        type="button"
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            radiusKm: prev.radiusKm < 10 ? 10 : 25,
                          }))
                        }
                        className="rounded-xl border border-[#EA580C] bg-white px-3 py-1.5 text-[12px] font-bold text-[#C2410C]"
                      >
                        Expand to {state.radiusKm < 10 ? "10" : "25"} km
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Map + Desktop Side Panel */}
              <div
                className={
                  fullscreen
                    ? "space-y-4"
                    : "grid gap-4 lg:grid-cols-[1.45fr_0.9fr]"
                }
              >
                <div className="space-y-4">
                  {viewMode === "map" ? (
                    <MandyaDemoMap
                      centerHospital={centerHospital}
                      hospitals={state.hospitals}
                      donorsInRadius={donorsInRadius}
                      bloodBanksInRadius={bloodBanksInRadius}
                      allBloodBanks={allBloodBanksWithDist}
                      camps={state.camps}
                      radiusKm={state.radiusKm}
                      filter={mapFilter}
                      selected={selected}
                      onSelect={setSelected}
                      fullscreen={fullscreen}
                      onToggleFullscreen={() => setFullscreen((f) => !f)}
                    />
                  ) : (
                    <div className="bc-card bg-white p-5 space-y-4">
                      <h3 className="text-[17px] font-extrabold text-[#0F172A]">
                        Donors inside {state.radiusKm} km ({donorsInRadius.length})
                      </h3>
                      {donorsInRadius.length === 0 ? (
                        <p className="text-[14px] text-[#64748B]">
                          No active donors inside {state.radiusKm} km. Expand the
                          radius or check Donor View weekly availability.
                        </p>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {donorsInRadius.map((entry) => {
                            const isAccepted =
                              entry.donor.responseStatus === "accepted" ||
                              entry.donor.responseStatus === "on_the_way";
                            return (
                              <button
                                key={entry.donor.id}
                                type="button"
                                onClick={() =>
                                  setSelected({ type: "donor", id: entry.donor.id })
                                }
                                className={`flex items-center justify-between gap-3 rounded-2xl border-2 p-4 text-left transition-all ${
                                  selected?.type === "donor" &&
                                  selected.id === entry.donor.id
                                    ? "border-[#0F172A] bg-[#F8FAFC]"
                                    : "border-[#E2E8F0] hover:border-[#16A34A]"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <span
                                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-black text-white ${
                                      isAccepted ? "bg-[#7C3AED]" : "bg-[#16A34A]"
                                    }`}
                                  >
                                    {entry.donor.bloodGroup}
                                  </span>
                                  <div>
                                    <p className="font-extrabold text-[#0F172A]">
                                      {entry.donor.name}
                                    </p>
                                    <p className="text-[12px] text-[#64748B]">
                                      {entry.donor.locationLabel} ·{" "}
                                      {entry.distanceKm} km
                                    </p>
                                  </div>
                                </div>
                                <span className="text-[11px] font-bold text-[#15803D]">
                                  {entry.donor.responseStatus === "on_the_way"
                                    ? "On My Way"
                                    : isAccepted
                                      ? "Accepted"
                                      : "Available"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <h3 className="pt-2 text-[17px] font-extrabold text-[#0F172A]">
                        Blood banks inside {state.radiusKm} km (
                        {bloodBanksInRadius.length})
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {bloodBanksInRadius.map((entry) => (
                          <button
                            key={entry.bank.id}
                            type="button"
                            onClick={() =>
                              setSelected({
                                type: "blood_bank",
                                id: entry.bank.id,
                              })
                            }
                            className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#E2E8F0] p-4 text-left hover:border-[#2563EB]"
                          >
                            <div>
                              <p className="font-extrabold text-[#0F172A]">
                                {entry.bank.name}
                              </p>
                              <p className="text-[12px] text-[#64748B]">
                                {entry.distanceKm} km · {entry.bank.category}
                              </p>
                            </div>
                            <span className="rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8]">
                              {entry.bank.scenario.replace(/_/g, " ")}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Ordered 3-category results directly below the map: 1. INDIVIDUAL DONORS FIRST */}
                  <div className="space-y-4">
                    {/* 1. AVAILABLE INDIVIDUAL DONORS (FIRST!) */}
                    <section className="rounded-2xl border-2 border-[#16A34A]/40 bg-white p-4 sm:p-5 space-y-3 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[16px] font-extrabold uppercase tracking-wide text-[#15803D]">
                            1. Available Individual Donors — {donorsInRadius.length} Found
                          </h3>
                          <p className="text-[12px] text-[#64748B]">
                            Blood Group: <strong>{formatBloodGroup(selectedBloodGroup)}</strong> ·{" "}
                            Within <strong>{state.radiusKm} km</strong> of {centerHospital.name} ·{" "}
                            Simulated hospital verification approved
                          </p>
                        </div>
                        {state.radiusKm < 25 && (
                          <button
                            type="button"
                            onClick={() =>
                              setState((prev) => ({
                                ...prev,
                                radiusKm: prev.radiusKm < 10 ? 10 : 25,
                              }))
                            }
                            className="rounded-xl border border-[#16A34A] bg-[#F0FDF4] px-3 py-1.5 text-[12px] font-bold text-[#15803D] hover:bg-[#DCFCE7]"
                          >
                            Expand to {state.radiusKm < 10 ? "10" : "25"} km
                          </button>
                        )}
                      </div>

                      {donorsInRadius.length === 0 ? (
                        <p className="rounded-xl bg-[#F8FAFC] p-4 text-[13px] text-[#64748B]">
                          No active {formatBloodGroup(selectedBloodGroup)} donors inside{" "}
                          {state.radiusKm} km. Expand the radius or reconfirm availability in Donor View.
                        </p>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {donorsInRadius.map((entry) => {
                            const isAccepted =
                              entry.donor.responseStatus === "accepted" ||
                              entry.donor.responseStatus === "on_the_way";
                            const isSel =
                              selected?.type === "donor" &&
                              selected.id === entry.donor.id;
                            return (
                              <article
                                key={entry.donor.id}
                                className={`rounded-2xl border-2 p-4 space-y-3 transition-all ${
                                  isSel
                                    ? "border-[#0F172A] bg-[#F8FAFC] shadow-sm"
                                    : isAccepted
                                      ? "border-[#C4B5FD] bg-[#F5F3FF]"
                                      : "border-[#BBF7D0] bg-[#F0FDF4]/40 hover:border-[#16A34A]"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelected({ type: "donor", id: entry.donor.id })
                                  }
                                  className="flex w-full items-start justify-between gap-2 text-left"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span
                                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-white ${
                                        isAccepted ? "bg-[#7C3AED]" : "bg-[#16A34A]"
                                      }`}
                                    >
                                      {formatBloodGroup(entry.donor.bloodGroup)}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-[15px] font-extrabold text-[#0F172A]">
                                        {entry.donor.name}
                                      </p>
                                      <p className="text-[12px] text-[#475569]">
                                        {entry.donor.locationLabel} ·{" "}
                                        <strong>{entry.distanceKm} km</strong>
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      isAccepted
                                        ? "bg-[#7C3AED] text-white"
                                        : entry.donor.responseStatus === "invited"
                                          ? "bg-[#FEF3C7] text-[#92400E]"
                                          : entry.donor.responseStatus === "declined"
                                            ? "bg-[#FEE2E2] text-[#991B1B]"
                                            : "bg-[#DCFCE7] text-[#166534]"
                                    }`}
                                  >
                                    {entry.donor.responseStatus === "on_the_way"
                                      ? "On My Way"
                                      : isAccepted
                                        ? "Accepted"
                                        : entry.donor.responseStatus === "invited"
                                          ? "Notified"
                                          : entry.donor.responseStatus === "declined"
                                            ? "Declined"
                                            : "Available to Donate"}
                                  </span>
                                </button>

                                <div className="text-[11px] text-[#475569] space-y-0.5">
                                  <p>
                                    <strong>Phone:</strong> {entry.donor.demoPhone} ·{" "}
                                    <span className="font-semibold text-[#15803D]">
                                      Verified in demo
                                    </span>
                                  </p>
                                  <p>
                                    <strong>Last Confirmed:</strong>{" "}
                                    {getDemoRelativeDayLabel(
                                      entry.donor.confirmedAt,
                                      demoNowMs
                                    )}{" "}
                                    · <strong>{entry.donor.verifiedDonations}</strong>{" "}
                                    demo donations
                                  </p>
                                </div>

                                <div className="grid grid-cols-3 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDialog({
                                        kind: "call",
                                        title: `Call ${entry.donor.name} (Demo)`,
                                        subtitle:
                                          "Demo mode simulates calling without contacting real people.",
                                        phone: entry.donor.demoPhone,
                                        targetType: "donor",
                                      })
                                    }
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-[11px] font-bold text-[#0F172A] hover:border-[#16A34A]"
                                  >
                                    CALL NOW
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMessageDraft(
                                        `Hi ${entry.donor.name}, ${formatBloodGroup(selectedBloodGroup)} ${getSimpleComponentTitle(state.request.component)} is needed at ${centerHospital.name} (Demo).`
                                      );
                                      setDialog({
                                        kind: "message",
                                        title: `Message ${entry.donor.name} (Demo)`,
                                        targetType: "donor",
                                        preset: "",
                                      });
                                    }}
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-[11px] font-bold text-[#0F172A] hover:border-[#2563EB]"
                                  >
                                    MESSAGE
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => requestDonationFromDonor(entry)}
                                    className="rounded-lg bg-[#DC2626] px-2 py-2 text-[11px] font-bold text-white hover:bg-[#B91C1C]"
                                  >
                                    REQUEST
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* 2. NEARBY BLOOD BANKS */}
                    <section className="rounded-2xl border border-[#BFDBFE] bg-white p-4 space-y-2.5">
                      <h3 className="text-[14px] font-extrabold uppercase tracking-wide text-[#1D4ED8]">
                        2. Nearby Blood Banks — {bloodBanksInRadius.length} Found
                      </h3>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {bloodBanksInRadius.map((entry) => (
                          <button
                            key={entry.bank.id}
                            type="button"
                            onClick={() =>
                              setSelected({ type: "blood_bank", id: entry.bank.id })
                            }
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3 text-left hover:border-[#2563EB]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-extrabold text-[#0F172A]">
                                {entry.bank.name}
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                {entry.distanceKm} km · {entry.bank.category}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                              {entry.bank.scenario.replace(/_/g, " ")}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>

                    {/* 3. NEARBY HOSPITALS */}
                    <section className="rounded-2xl border border-[#FECACA] bg-white p-4 space-y-2.5">
                      <h3 className="text-[14px] font-extrabold uppercase tracking-wide text-[#B91C1C]">
                        3. Nearby Hospitals — {state.hospitals.length} Listed
                      </h3>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {state.hospitals.map((h) => {
                          const dist = Number(
                            haversineKm(centerHospital.location, h.location).toFixed(1)
                          );
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() =>
                                setSelected({ type: "hospital", id: h.id })
                              }
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3 text-left hover:border-[#DC2626]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-extrabold text-[#0F172A]">
                                  {h.name}
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {dist} km · {h.locationLabel}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                                {h.id === centerHospital.id ? "Center" : "Select"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </div>
                </div>

                {/* Desktop Side Panel / Info Card (also accessible below map on mobile) */}
                <aside className="space-y-4">
                  {/* DONOR INFO CARD */}
                  {selectedDonorEntry && (
                    <div className="bc-card-elevated border-2 border-[#16A34A] bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`inline-flex h-12 w-12 items-center justify-center rounded-full text-[15px] font-black text-white ${
                              selectedDonorEntry.donor.responseStatus === "accepted" ||
                              selectedDonorEntry.donor.responseStatus === "on_the_way"
                                ? "bg-[#7C3AED]"
                                : "bg-[#16A34A]"
                            }`}
                          >
                            {selectedDonorEntry.donor.bloodGroup}
                          </span>
                          <div>
                            <h3 className="text-[19px] font-extrabold text-[#0F172A]">
                              {selectedDonorEntry.donor.name}
                            </h3>
                            <p className="inline-flex items-center gap-1 text-[12px] font-bold text-[#15803D]">
                              <BadgeCheck className="h-3.5 w-3.5" />
                              Phone Verified (Demo)
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(null)}
                          aria-label="Close card"
                          className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <dl className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-[12px]">
                        <div>
                          <dt className="text-[#64748B]">Blood Group</dt>
                          <dd className="font-extrabold text-[#DC2626]">
                            {selectedDonorEntry.donor.bloodGroup}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Distance</dt>
                          <dd className="font-extrabold text-[#0F172A]">
                            {selectedDonorEntry.distanceKm} km
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Location</dt>
                          <dd className="font-semibold text-[#0F172A]">
                            {selectedDonorEntry.donor.locationLabel}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Last confirmed</dt>
                          <dd className="font-semibold text-[#0F172A]">
                            {getDemoRelativeDayLabel(
                              selectedDonorEntry.donor.confirmedAt,
                              demoNowMs
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Verified donations</dt>
                          <dd className="font-bold text-[#0F172A]">
                            {selectedDonorEntry.donor.verifiedDonations}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Status</dt>
                          <dd className="font-bold text-[#15803D]">
                            {selectedDonorEntry.donor.responseStatus === "accepted"
                              ? "Accepted Request"
                              : selectedDonorEntry.donor.responseStatus === "on_the_way"
                                ? "On My Way"
                                : selectedDonorEntry.donor.responseStatus === "invited"
                                  ? "Notification Sent"
                                  : selectedDonorEntry.donor.responseStatus === "declined"
                                    ? "Declined"
                                    : "Ready to receive requests"}
                          </dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "call",
                              title: `Call ${selectedDonorEntry.donor.name} (Simulated)`,
                              subtitle: "Demo mode never contacts real people.",
                              phone: selectedDonorEntry.donor.demoPhone,
                              targetType: "donor",
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call Donor
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMessageDraft(
                              `Hi ${selectedDonorEntry.donor.name}, we have a verified demo request for ${formatBloodGroup(selectedBloodGroup)} ${getSimpleComponentTitle(state.request.component)} at ${centerHospital.name}.`
                            );
                            setDialog({
                              kind: "message",
                              title: `Message ${selectedDonorEntry.donor.name} (Demo)`,
                              targetType: "donor",
                              preset: "",
                            });
                          }}
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          Send Message
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestDonationFromDonor(selectedDonorEntry)
                          }
                          className="bc-btn-primary !min-h-[40px] !text-[12px] col-span-2"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Request Donation
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "profile",
                              donor: selectedDonorEntry.donor,
                              distanceKm: selectedDonorEntry.distanceKm,
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px] col-span-2"
                        >
                          <User className="h-3.5 w-3.5" />
                          View Profile
                        </button>
                      </div>
                    </div>
                  )}

                  {/* BLOOD BANK INFO CARD */}
                  {selectedBankEntry && (
                    <div className="bc-card-elevated border-2 border-[#2563EB] bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#1D4ED8]">
                            {selectedBankEntry.bank.category}
                          </span>
                          <h3 className="mt-1 text-[18px] font-extrabold text-[#0F172A]">
                            {selectedBankEntry.bank.name}
                          </h3>
                          <p className="text-[12px] text-[#64748B]">
                            {selectedBankEntry.bank.address} ·{" "}
                            <strong>{selectedBankEntry.distanceKm} km</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(null)}
                          aria-label="Close card"
                          className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="text-[12px] text-[#475569] space-y-1">
                        <p>
                          <strong>Hours:</strong>{" "}
                          {selectedBankEntry.bank.operatingHours}
                        </p>
                        <p>
                          <strong>Contact:</strong>{" "}
                          {selectedBankEntry.bank.demoPhone}
                        </p>
                        <p>
                          <strong>Available groups:</strong>{" "}
                          {selectedBankEntry.bank.availableGroups.join(", ")}
                        </p>
                      </div>

                      {/* Component-wise stock snapshot for selected blood group */}
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5 text-[12px]">
                        <p className="font-bold text-[#0F172A]">
                          Demo stock for {formatBloodGroup(selectedBloodGroup)}:
                        </p>
                        {(
                          [
                            ["Whole Blood", selectedBankEntry.bank.inventoryByGroup[selectedBloodGroup].whole_blood],
                            ["Packed Red Blood Cells", selectedBankEntry.bank.inventoryByGroup[selectedBloodGroup].prbc],
                            ["Fresh Frozen Plasma", selectedBankEntry.bank.inventoryByGroup[selectedBloodGroup].ffp],
                            ["Platelets", selectedBankEntry.bank.inventoryByGroup[selectedBloodGroup].platelets],
                            ["Cryoprecipitate", selectedBankEntry.bank.inventoryByGroup[selectedBloodGroup].cryoprecipitate],
                          ] as const
                        ).map(([label, qty]) => (
                          <div key={label} className="flex justify-between">
                            <span className="text-[#475569]">{label}</span>
                            <span
                              className={`font-extrabold ${
                                qty >= 3
                                  ? "text-[#15803D]"
                                  : qty > 0
                                    ? "text-[#B45309]"
                                    : "text-[#DC2626]"
                              }`}
                            >
                              {qty} unit(s)
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Out of stock message + Find Nearby Donors button */}
                      {(selectedBankEntry.bank.scenario === "out_of_stock" ||
                        getComponentStockForBank(
                          selectedBankEntry.bank,
                          selectedBloodGroup,
                          state.request.component
                        ) === 0) && (
                        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 space-y-2 text-[12px] text-[#7F1D1D]">
                          <p className="font-bold">
                            Blood is currently unavailable here. Find nearby
                            willing donors.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setMapFilter("donors");
                              if (donorsInRadius[0]) {
                                setSelected({
                                  type: "donor",
                                  id: donorsInRadius[0].donor.id,
                                });
                              }
                            }}
                            className="bc-btn-primary !min-h-[36px] !px-3 !text-[12px]"
                          >
                            Find Nearby Donors
                          </button>
                        </div>
                      )}

                      {selectedBankEntry.bank.lastConfirmationNote && (
                        <p className="rounded-xl bg-[#EFF6FF] px-3 py-2 text-[12px] font-medium text-[#1E40AF]">
                          {selectedBankEntry.bank.lastConfirmationNote}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "call",
                              title: `Call ${selectedBankEntry.bank.name} (Demo)`,
                              subtitle: "Simulated blood bank desk call.",
                              phone: selectedBankEntry.bank.demoPhone,
                              targetType: "blood_bank",
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call Blood Bank
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "directions",
                              title: selectedBankEntry.bank.name,
                              address: selectedBankEntry.bank.address,
                              lat: selectedBankEntry.bank.location.lat,
                              lng: selectedBankEntry.bank.location.lng,
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Get Directions
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "stock",
                              bank: selectedBankEntry.bank,
                              distanceKm: selectedBankEntry.distanceKm,
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          View Stock
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requestStockConfirmation(selectedBankEntry.bank)
                          }
                          className="bc-btn-primary !bg-[#2563EB] !border-[#2563EB] !min-h-[40px] !text-[12px]"
                        >
                          Request Confirmation
                        </button>
                      </div>
                    </div>
                  )}

                  {/* HOSPITAL INFO CARD */}
                  {selectedHospital && (
                    <div className="bc-card-elevated border-2 border-[#DC2626] bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#B91C1C]">
                            {selectedHospital.verificationStatus}
                          </span>
                          <h3 className="mt-1 text-[18px] font-extrabold text-[#0F172A]">
                            {selectedHospital.name}
                          </h3>
                          <p className="text-[12px] text-[#64748B]">
                            {selectedHospital.address}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(null)}
                          aria-label="Close card"
                          className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] p-3 text-[12px]">
                        <div>
                          <dt className="text-[#64748B]">Distance</dt>
                          <dd className="font-bold text-[#0F172A]">
                            {Number(
                              haversineKm(
                                centerHospital.location,
                                selectedHospital.location
                              ).toFixed(1)
                            )}{" "}
                            km from center
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Blood bank on-site</dt>
                          <dd className="font-bold text-[#15803D]">
                            {selectedHospital.hasBloodBank ? "Yes (Demo)" : "No"}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-[#64748B]">Emergency desk</dt>
                          <dd className="font-bold text-[#DC2626]">
                            {selectedHospital.emergencyPhone}
                          </dd>
                        </div>
                      </dl>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "call",
                              title: `Call ${selectedHospital.name} (Demo)`,
                              subtitle: "Simulated hospital blood desk call.",
                              phone: selectedHospital.emergencyPhone,
                              targetType: "hospital",
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call Hospital
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "directions",
                              title: selectedHospital.name,
                              address: selectedHospital.address,
                              lat: selectedHospital.location.lat,
                              lng: selectedHospital.location.lng,
                            })
                          }
                          className="bc-btn-neutral !min-h-[40px] !text-[12px]"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Get Directions
                        </button>
                        <button
                          type="button"
                          onClick={() => selectHospitalAsCenter(selectedHospital)}
                          className="bc-btn-primary !min-h-[40px] !text-[12px]"
                        >
                          Select This Hospital
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            selectHospitalAsCenter(selectedHospital);
                            setState((prev) => ({ ...prev, activeStep: 2 }));
                          }}
                          className="bc-btn-secondary !min-h-[40px] !text-[12px]"
                        >
                          Request Blood
                        </button>
                      </div>
                    </div>
                  )}

                  {/* CAMP INFO CARD */}
                  {selectedCamp && (
                    <div className="bc-card-elevated border-2 border-[#EA580C] bg-white p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex rounded-full bg-[#FFF7ED] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#C2410C]">
                            Donation Camp (Demo)
                          </span>
                          <h3 className="mt-1 text-[18px] font-extrabold text-[#0F172A]">
                            {selectedCamp.name}
                          </h3>
                          <p className="text-[12px] text-[#64748B]">
                            {selectedCamp.organiser}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(null)}
                          aria-label="Close card"
                          className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-1 rounded-xl bg-[#FFF7ED] p-3 text-[12px] text-[#7C2D12]">
                        <p>
                          <strong>When:</strong> {selectedCamp.dateLabel} ·{" "}
                          {selectedCamp.timeLabel}
                        </p>
                        <p>
                          <strong>Venue:</strong> {selectedCamp.venue}
                        </p>
                        <p>
                          <strong>Distance:</strong>{" "}
                          {Number(
                            haversineKm(
                              centerHospital.location,
                              selectedCamp.location
                            ).toFixed(1)
                          )}{" "}
                          km
                        </p>
                        <p>
                          <strong>Slots remaining:</strong>{" "}
                          {selectedCamp.slotsAvailable}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCampRegistration(selectedCamp.id)}
                        className={`w-full ${
                          selectedCamp.registered
                            ? "bc-btn-neutral"
                            : "bc-btn-primary !bg-[#EA580C] !border-[#EA580C]"
                        }`}
                      >
                        <Calendar className="h-4 w-4" />
                        {selectedCamp.registered
                          ? "Cancel Demo Registration"
                          : "Register for Camp (Demo)"}
                      </button>
                    </div>
                  )}

                  {/* Default Helpful Hint Card when no marker is clicked yet */}
                  {!selected && (
                    <div className="bc-card bg-white p-5 space-y-3">
                      <h3 className="text-[16px] font-extrabold text-[#0F172A]">
                        Click any coloured marker
                      </h3>
                      <ul className="space-y-2 text-[13px] text-[#475569]">
                        <li className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-full bg-[#16A34A]" />
                          <strong>Green (B+):</strong> View donor, Call, Message
                          or send Request Donation notification.
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-full bg-[#7C3AED]" />
                          <strong>Purple (B+):</strong> Donor accepted the
                          request!
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-[4px] bg-[#2563EB]" />
                          <strong>Blue (+):</strong> Blood bank component stock
                          &amp; confirmation simulator.
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-[4px] bg-[#DC2626]" />
                          <strong>Red (H):</strong> Switch center hospital and
                          recalculate all distances.
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-full bg-[#EA580C]" />
                          <strong>Orange (CAMP):</strong> Upcoming Mandya
                          donation camps.
                        </li>
                      </ul>

                      <div className="rounded-xl bg-[#F8FAFC] p-3 text-[12px] text-[#475569]">
                        <strong>Try the radius test:</strong> Switch between{" "}
                        <strong>5 km (2 donors)</strong>,{" "}
                        <strong>10 km (3 donors)</strong>, and{" "}
                        <strong>25 km (4 donors)</strong>, then back to 5 km!
                      </div>
                    </div>
                  )}

                  {/* Requester Notification Feed */}
                  {state.notifications.filter((n) => n.toRole === "requester")
                    .length > 0 && (
                    <div className="bc-card bg-white p-4 space-y-2.5">
                      <h3 className="flex items-center gap-2 text-[14px] font-extrabold text-[#0F172A]">
                        <Bell className="h-4 w-4 text-[#DC2626]" />
                        Live Donor Response Alerts
                      </h3>
                      {state.notifications
                        .filter((n) => n.toRole === "requester")
                        .slice(0, 4)
                        .map((n) => (
                          <div
                            key={n.id}
                            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px]"
                          >
                            <p className="font-bold text-[#0F172A]">{n.title}</p>
                            <p className="mt-0.5 text-[#475569]">{n.body}</p>
                          </div>
                        ))}
                    </div>
                  )}
                </aside>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* ROLE 2: DONOR VIEW (Notifications + Weekly Availability Sim)     */}
      {/* ================================================================ */}
      {state.activeRole === "donor" && (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            {/* Switch active demo donor */}
            <div className="bc-card bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[19px] font-extrabold text-[#0F172A]">
                  Donor View — Switch Fictional Donor
                </h2>
                <span className="text-[12px] text-[#64748B]">
                  Active donor profile shown below
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {state.donors
                  .filter(
                    (d) =>
                      d.bloodGroup === selectedBloodGroup ||
                      d.id === activeDonor.id ||
                      state.notifications.some(
                        (n) => n.toRole === "donor" && n.donorId === d.id
                      )
                  )
                  .map((d) => {
                  const hasNotif = state.notifications.some(
                    (n) =>
                      n.toRole === "donor" &&
                      n.donorId === d.id &&
                      n.status === "unread"
                  );
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, activeDonorId: d.id }))
                      }
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold ${
                        activeDonor.id === d.id
                          ? "bg-[#16A34A] text-white"
                          : "border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#16A34A]"
                      }`}
                    >
                      {d.name} ({d.bloodGroup})
                      {hasNotif && (
                        <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#DC2626] ring-2 ring-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Incoming Donor Emergency Notifications */}
            <section className="bc-card-elevated bg-white p-5 space-y-4">
              <h3 className="flex items-center gap-2 text-[18px] font-extrabold text-[#0F172A]">
                <Bell className="h-5 w-5 text-[#DC2626]" />
                Incoming Emergency Blood Requests ({activeDonorNotifs.length})
              </h3>
              {activeDonorNotifs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-[14px] text-[#64748B]">
                  No incoming donation notification for{" "}
                  <strong>{activeDonor.name}</strong> yet. Switch to{" "}
                  <strong>Requester View</strong>, click their green marker, and
                  tap <strong>Request Donation</strong>!
                </div>
              ) : (
                <div className="space-y-3">
                  {activeDonorNotifs.map((n) => (
                    <article
                      key={n.id}
                      className="rounded-2xl border-2 border-[#FECACA] bg-[#FEF2F2]/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white">
                          {n.title}
                        </span>
                        <span className="inline-flex rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#166534]">
                          Hospital Verification: Approved
                        </span>
                      </div>
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        A patient requires your help.
                      </p>
                      <dl className="grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-3">
                        <div>
                          <dt className="text-[#64748B]">Blood Group</dt>
                          <dd className="font-extrabold text-[#DC2626]">
                            {formatBloodGroup(n.bloodGroup)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Component</dt>
                          <dd className="font-bold text-[#0F172A]">
                            {getSimpleComponentTitle(n.component)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Hospital</dt>
                          <dd className="font-bold text-[#0F172A]">
                            {n.hospitalName}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Distance</dt>
                          <dd className="font-bold text-[#0F172A]">
                            {n.distanceKm} km
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#64748B]">Urgency</dt>
                          <dd className="font-extrabold text-[#B91C1C]">
                            {n.urgency}
                          </dd>
                        </div>
                      </dl>
                      <p className="text-[13px] font-semibold text-[#334155]">
                        Are you willing to donate blood?
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {n.status === "unread" && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleDonorResponse(activeDonor.id, n.id, "accepted")
                              }
                              className="bc-btn-primary !bg-[#7C3AED] !border-[#7C3AED] !min-h-[40px] !text-[13px]"
                            >
                              Accept (Turn Marker Purple)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDonorResponse(activeDonor.id, n.id, "declined")
                              }
                              className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                            >
                              Decline
                            </button>
                          </>
                        )}
                        {n.status === "accepted" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDonorResponse(activeDonor.id, n.id, "on_the_way")
                            }
                            className="bc-btn-primary !bg-[#EA580C] !border-[#EA580C] !min-h-[40px] !text-[13px]"
                          >
                            On My Way
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelected({ type: "donor", id: activeDonor.id });
                            setState((prev) => ({
                              ...prev,
                              activeRole: "requester",
                              activeStep: 6,
                            }));
                          }}
                          className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                        >
                          View Details on Map
                        </button>
                      </div>
                      {n.status === "accepted" && (
                        <p className="text-[11px] font-semibold text-[#5B21B6]">
                          Accepted — the hospital must still confirm donation
                          completion to fulfill this request.
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Weekly Availability Verification Panel */}
            <section className="bc-card bg-white p-5 space-y-4">
              <div>
                <span className="inline-flex rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                  Weekly Availability Verification (Every 7 Days)
                </span>
                <h3 className="mt-1.5 text-[18px] font-extrabold text-[#0F172A]">
                  Are you still available to donate blood?
                </h3>
                <p className="text-[13px] text-[#64748B]">
                  Last confirmed:{" "}
                  <strong>
                    {getDemoRelativeDayLabel(activeDonor.confirmedAt, demoNowMs)}
                  </strong>{" "}
                  · Status:{" "}
                  <strong>
                    {getDemoDonorInactiveReason(activeDonor, demoNowMs) ??
                      "Active on map"}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "available")}
                  className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[40px] !text-[13px]"
                >
                  Yes, I am available
                </button>
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "unavailable")}
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  Currently unavailable
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDonorAvailability(activeDonor.id, "recently_donated")
                  }
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  I recently donated
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocationDraft(activeDonor.locationLabel);
                    setDialog({ kind: "update_location", donor: activeDonor });
                  }}
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  Update my location
                </button>
              </div>
              <p className="text-[11px] text-[#64748B]">
                Availability confirmation does not replace medical eligibility
                screening at the blood centre.
              </p>
            </section>
          </div>

          {/* Right Column: Profile Toggle + Simulation Controls + History */}
          <div className="space-y-5">
            <section className="bc-card bg-white p-5 space-y-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#16A34A] text-[15px] font-black text-white">
                  {activeDonor.bloodGroup}
                </span>
                <div>
                  <h3 className="text-[18px] font-extrabold text-[#0F172A]">
                    {activeDonor.name}
                  </h3>
                  <p className="text-[12px] text-[#64748B]">
                    {activeDonor.locationLabel} · {activeDonor.verifiedDonations}{" "}
                    verified donations (demo)
                  </p>
                </div>
              </div>

              {/* Large Availability Toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "available")}
                  className={`rounded-xl border-2 p-3 text-[13px] font-extrabold ${
                    activeDonor.availability === "available"
                      ? "border-[#16A34A] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] text-[#64748B]"
                  }`}
                >
                  Available to Donate
                </button>
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "unavailable")}
                  className={`rounded-xl border-2 p-3 text-[13px] font-extrabold ${
                    activeDonor.availability !== "available"
                      ? "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]"
                      : "border-[#E2E8F0] text-[#64748B]"
                  }`}
                >
                  Currently Unavailable
                </button>
              </div>
            </section>

            {/* Demo Simulation Controls */}
            <section className="rounded-2xl border-2 border-[#DDD6FE] bg-[#F5F3FF] p-5 space-y-3">
              <h3 className="text-[15px] font-extrabold text-[#5B21B6]">
                Demo Simulation Controls (Weekly Rule)
              </h3>
              <p className="text-[12px] text-[#4C1D95]">
                Demo clock offset:{" "}
                <strong>+{state.clockOffsetDays} day(s)</strong>. Active donors
                on map: <strong>{donorsInRadius.length}</strong> (inside{" "}
                {state.radiusKm} km).
              </p>
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={simulateSevenDaysPassing}
                  className="bc-btn-primary !bg-[#7C3AED] !border-[#7C3AED] !min-h-[40px] !text-[13px]"
                >
                  <Clock className="h-4 w-4" />
                  Simulate 7 Days Passing
                </button>
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "available")}
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  Confirm Availability ({activeDonor.name})
                </button>
                <button
                  type="button"
                  onClick={() => setDonorAvailability(activeDonor.id, "unavailable")}
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  Mark Donor Unavailable ({activeDonor.name})
                </button>
                <button
                  type="button"
                  onClick={resetDemo}
                  className="bc-btn-neutral !min-h-[40px] !text-[13px]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset Demo
                </button>
              </div>
            </section>

            {/* Donation History */}
            <section className="bc-card bg-white p-5 space-y-3">
              <h3 className="text-[15px] font-extrabold text-[#0F172A]">
                Donation History (Demo)
              </h3>
              {state.donationHistory.filter((h) => h.donorId === activeDonor.id)
                .length === 0 ? (
                <p className="text-[13px] text-[#64748B]">
                  {activeDonor.verifiedDonations} historical demo donations on
                  record.
                </p>
              ) : (
                <ul className="space-y-2 text-[12px]">
                  {state.donationHistory
                    .filter((h) => h.donorId === activeDonor.id)
                    .map((h) => (
                      <li
                        key={h.id}
                        className="rounded-xl bg-[#F8FAFC] p-3 flex justify-between"
                      >
                        <div>
                          <p className="font-bold text-[#0F172A]">
                            {h.centreName}
                          </p>
                          <p className="text-[#64748B]">
                            {h.date} · {h.component}
                          </p>
                        </div>
                        <span className="font-bold text-[#15803D]">
                          {h.status}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* ROLE 3: HOSPITAL VIEW                                            */}
      {/* ================================================================ */}
      {state.activeRole === "hospital" && (
        <section className="bc-card-elevated bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#DC2626]">
                Hospital Verification Desk (Demo)
              </span>
              <h2 className="mt-1 text-[22px] font-extrabold text-[#0F172A]">
                {centerHospital.name}
              </h2>
            </div>
            <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-bold text-[#0F172A]">
              Status: {state.request.status.replace(/_/g, " ")}
            </span>
          </div>

          <div className="grid gap-3 rounded-2xl bg-[#F8FAFC] p-4 sm:grid-cols-4 text-[13px]">
            <div>
              <p className="text-[#64748B]">Request ID</p>
              <p className="font-bold text-[#0F172A]">{state.request.id}</p>
            </div>
            <div>
              <p className="text-[#64748B]">Blood Group</p>
              <p className="font-extrabold text-[#DC2626]">
                {formatBloodGroup(selectedBloodGroup)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Component</p>
              <p className="font-bold text-[#0F172A]">
                {getSimpleComponentTitle(state.request.component)}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Accepted Donors</p>
              <p className="font-extrabold text-[#7C3AED]">
                {acceptedDonors.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  request: { ...prev.request, status: "approved" },
                }));
                showToast("Request approved by demo hospital.");
              }}
              className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A]"
            >
              Approve Request
            </button>
            <button
              type="button"
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  request: { ...prev.request, status: "rejected" },
                }));
                showToast("Request rejected in demo mode.");
              }}
              className="bc-btn-secondary"
            >
              Reject Request
            </button>
            <button
              type="button"
              onClick={() => {
                setState((prev) => ({
                  ...prev,
                  request: { ...prev.request, status: "fulfilled" },
                }));
                showToast("Hospital confirmed donation completion & blood supply fulfilled!");
              }}
              className="bc-btn-primary !bg-[#0F172A] !border-[#0F172A]"
            >
              Confirm Supply &amp; Fulfill
            </button>
          </div>
          <p className="text-[12px] text-[#64748B]">
            Accepting a donation request never marks it fulfilled automatically
            — the hospital confirms final completion here.
          </p>

          {state.messages.length > 0 && (
            <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
              <h3 className="text-[14px] font-bold text-[#0F172A]">
                Simulated Communication Log
              </h3>
              {state.messages.slice(0, 6).map((m) => (
                <p
                  key={m.id}
                  className="rounded-xl bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#334155]"
                >
                  <strong>
                    [{m.kind.toUpperCase()}] {m.targetName}:
                  </strong>{" "}
                  {m.text}
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* ROLE 4: BLOOD BANK VIEW                                          */}
      {/* ================================================================ */}
      {state.activeRole === "blood_bank" && (
        <section className="bc-card-elevated bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[22px] font-extrabold text-[#0F172A]">
              Blood Bank View (Demo Inventory)
            </h2>
            <div className="flex flex-wrap gap-2">
              {state.bloodBanks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActiveBankViewId(b.id)}
                  className={`rounded-xl px-3 py-1.5 text-[12px] font-bold ${
                    activeBankViewId === b.id
                      ? "bg-[#2563EB] text-white"
                      : "border border-[#CBD5E1] bg-white text-[#334155]"
                  }`}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const bank =
              state.bloodBanks.find((b) => b.id === activeBankViewId) ??
              state.bloodBanks[0]!;
            const inv = bank.inventoryByGroup[selectedBloodGroup];
            return (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 grid gap-3 sm:grid-cols-5 text-center">
                  {(
                    [
                      ["whole_blood", "Whole Blood"],
                      ["prbc", "Packed Red Blood Cells"],
                      ["ffp", "Fresh Frozen Plasma"],
                      ["platelets", "Platelets"],
                      ["cryoprecipitate", "Cryoprecipitate"],
                    ] as const
                  ).map(([key, label]) => (
                    <div
                      key={key}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-3 space-y-2"
                    >
                      <p className="text-[11px] font-bold text-[#64748B]">
                        {label}
                      </p>
                      <p className="text-[22px] font-extrabold text-[#0F172A]">
                        {inv[key]}
                      </p>
                      <div className="flex justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              bloodBanks: prev.bloodBanks.map((b) =>
                                b.id === bank.id
                                  ? {
                                      ...b,
                                      inventoryByGroup: {
                                        ...b.inventoryByGroup,
                                        [selectedBloodGroup]: {
                                          ...b.inventoryByGroup[selectedBloodGroup],
                                          [key]: Math.max(
                                            0,
                                            b.inventoryByGroup[selectedBloodGroup][key] - 1
                                          ),
                                        },
                                      },
                                    }
                                  : b
                              ),
                            }))
                          }
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-0.5 text-[12px] font-bold"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              bloodBanks: prev.bloodBanks.map((b) =>
                                b.id === bank.id
                                  ? {
                                      ...b,
                                      inventoryByGroup: {
                                        ...b.inventoryByGroup,
                                        [selectedBloodGroup]: {
                                          ...b.inventoryByGroup[selectedBloodGroup],
                                          [key]:
                                            b.inventoryByGroup[selectedBloodGroup][key] + 1,
                                        },
                                      },
                                    }
                                  : b
                              ),
                            }))
                          }
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-0.5 text-[12px] font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="text-[15px] font-extrabold text-[#0F172A] mb-2">
                    Recent Stock Confirmation Requests ({state.stockRequests.length})
                  </h3>
                  {state.stockRequests.length === 0 ? (
                    <p className="text-[13px] text-[#64748B]">
                      Click a BLUE blood bank marker in Requester View and tap{" "}
                      <strong>Request Confirmation</strong> to simulate a stock
                      inquiry.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {state.stockRequests.slice(0, 5).map((sr) => (
                        <div
                          key={sr.id}
                          className="rounded-xl border border-[#E2E8F0] p-3 text-[13px] flex flex-wrap justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-[#0F172A]">
                              {sr.bloodBankName} — {formatBloodGroup(sr.bloodGroup)}{" "}
                              {getSimpleComponentTitle(sr.component)}
                            </p>
                            <p className="text-[12px] text-[#475569]">{sr.note}</p>
                          </div>
                          <span className="h-fit rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                            {sr.status.replace(/_/g, " ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* ================================================================ */}
      {/* SIMULATED ACTION DIALOGS (Call / Message / Profile / Stock / Dir)*/}
      {/* ================================================================ */}
      {dialog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs"
          onClick={() => setDialog(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[18px] font-extrabold text-[#0F172A]">
                {dialog.kind === "profile"
                  ? `${dialog.donor.name} — Demo Profile`
                  : dialog.kind === "stock"
                    ? `${dialog.bank.name} — Full Stock`
                    : dialog.kind === "update_location"
                      ? "Update Demo Locality"
                      : dialog.title}
              </h3>
              <button
                type="button"
                onClick={() => setDialog(null)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {dialog.kind === "call" && (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                  <Phone className="h-8 w-8" />
                </div>
                <p className="text-[20px] font-extrabold text-[#0F172A]">
                  {dialog.phone}
                </p>
                <p className="text-[13px] text-[#64748B]">{dialog.subtitle}</p>
                <button
                  type="button"
                  onClick={() => {
                    logSimulatedAction(
                      dialog.title,
                      dialog.targetType,
                      "call",
                      `Simulated call placed to ${dialog.phone}`
                    );
                    showToast(`Simulated call logged for ${dialog.phone}.`);
                    setDialog(null);
                  }}
                  className="bc-btn-primary w-full !bg-[#16A34A] !border-[#16A34A]"
                >
                  End Simulated Call &amp; Log
                </button>
              </div>
            )}

            {dialog.kind === "message" && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#64748B]">
                  Demo mode simulates sending a message inside the app without
                  contacting anyone.
                </p>
                <textarea
                  rows={4}
                  value={messageDraft}
                  onChange={(e) => setMessageDraft(e.target.value)}
                  className="bc-input !py-3"
                />
                <button
                  type="button"
                  onClick={() => {
                    logSimulatedAction(
                      dialog.title,
                      dialog.targetType,
                      "message",
                      messageDraft || "Simulated coordination message."
                    );
                    showToast("Simulated message sent and logged in Hospital View.");
                    setDialog(null);
                  }}
                  className="bc-btn-primary w-full"
                >
                  Send Simulated Message
                </button>
              </div>
            )}

            {dialog.kind === "profile" && (
              <div className="space-y-3 text-[13px]">
                <dl className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8FAFC] p-3.5">
                  <div>
                    <dt className="text-[#64748B]">Blood Group</dt>
                    <dd className="font-extrabold text-[#DC2626]">
                      {dialog.donor.bloodGroup}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Distance</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {dialog.distanceKm} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Locality</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {dialog.donor.locationLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Verified Donations</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {dialog.donor.verifiedDonations}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Last Donation</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {dialog.donor.lastDonationDate}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Preferred Radius</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {dialog.donor.preferredRadiusKm} km
                    </dd>
                  </div>
                </dl>
                <p className="text-[11px] text-[#64748B]">
                  Fictional demo profile. In production, final medical screening
                  is always performed at the blood centre.
                </p>
              </div>
            )}

            {dialog.kind === "directions" && (
              <div className="space-y-3 text-[13px]">
                <p className="text-[#475569]">{dialog.address}</p>
                <p className="rounded-xl bg-[#F8FAFC] p-3 font-mono text-[12px] text-[#334155]">
                  Coordinates: {dialog.lat.toFixed(4)}, {dialog.lng.toFixed(4)}
                </p>
                <a
                  href={`https://www.openstreetmap.org/directions?from=${centerHospital.location.lat}%2C${centerHospital.location.lng}&to=${dialog.lat}%2C${dialog.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bc-btn-primary w-full"
                >
                  Open Route in OpenStreetMap
                </a>
              </div>
            )}

            {dialog.kind === "stock" && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#64748B]">
                  Simulated inventory for {formatBloodGroup(selectedBloodGroup)}{" "}
                  at {dialog.bank.name} ({dialog.distanceKm} km away):
                </p>
                <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] text-[13px]">
                  {SIMPLE_BLOOD_COMPONENTS.filter((c) => c.id !== "not_sure").map(
                    (c) => {
                      const qty = getComponentStockForBank(
                        dialog.bank,
                        selectedBloodGroup,
                        c.id
                      );
                      return (
                        <div
                          key={c.id}
                          className="flex items-center justify-between px-3.5 py-2.5"
                        >
                          <span className="font-semibold text-[#0F172A]">
                            {c.title}
                          </span>
                          <span
                            className={`font-extrabold ${
                              qty >= 3
                                ? "text-[#15803D]"
                                : qty > 0
                                  ? "text-[#B45309]"
                                  : "text-[#DC2626]"
                            }`}
                          >
                            {qty} unit(s)
                          </span>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {dialog.kind === "update_location" && (
              <div className="space-y-3">
                <label className="block text-[13px] font-semibold text-[#334155]">
                  New locality for {dialog.donor.name}
                </label>
                <input
                  type="text"
                  value={locationDraft}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  className="bc-input"
                />
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      donors: prev.donors.map((d) =>
                        d.id === dialog.donor.id
                          ? {
                              ...d,
                              locationLabel: locationDraft.trim() || d.locationLabel,
                              confirmedAt: new Date(demoNowMs).toISOString(),
                            }
                          : d
                      ),
                    }));
                    showToast("Demo donor locality updated & availability reconfirmed!");
                    setDialog(null);
                  }}
                  className="bc-btn-primary w-full"
                >
                  Save &amp; Reconfirm Location
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle footer reminder */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-[12px] text-[#64748B]">
        <span className="flex items-center gap-1.5">
          <Heart className="h-3.5 w-3.5 text-[#DC2626]" />
          <Building2 className="h-3.5 w-3.5 text-[#2563EB]" />
          <Hospital className="h-3.5 w-3.5 text-[#DC2626]" />
          <Users className="h-3.5 w-3.5 text-[#16A34A]" />
          <Droplet className="h-3.5 w-3.5 text-[#7C3AED]" />
          All Mandya Demo names, contacts, inventory &amp; requests are fictional
          sample data for evaluation.
        </span>
        <span>Distances computed live via Haversine formula</span>
      </div>
    </div>
  );
}
