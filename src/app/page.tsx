import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  Lock,
  MapPin,
  Radar,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { OGD_SOURCE_META, listOgdCentres } from "@/lib/db/ogd-directory";
import {
  BLOOD_GROUPS,
  formatBloodGroup,
  getBloodComponentLabel,
} from "@/lib/domain/blood";
import { getBackendMode } from "@/lib/env";
import { listUpcomingCamps } from "@/lib/services/camps-service";
import { queryPublicStock } from "@/lib/services/stock-service";
import { formatDateOnly, formatRelativeTime } from "@/lib/format";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { IntroAnimation } from "@/components/IntroAnimation";
import { HeroMapIllustration } from "@/components/HeroMapIllustration";
import { RadiusExpansionDemo } from "@/components/RadiusExpansionDemo";
import { BloodComponentsSection } from "@/components/BloodComponentsSection";
import { ImpactCounters } from "@/components/ImpactCounters";
import { FaqAccordion } from "@/components/FaqAccordion";
import { StatusBadge, requestStatusToBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

const HOW_IT_WORKS_STEPS = [
  {
    step: "STEP 1",
    title: "Raise a Blood Request",
    body: "Patients or family members submit blood group, blood component, units, hospital, urgency, and optional supporting document.",
    Icon: Activity,
  },
  {
    step: "STEP 2",
    title: "Hospital Verification",
    body: "The selected hospital verifies request authenticity, blood group, component, and urgency. Unverified requests never alert donors.",
    Icon: ShieldCheck,
  },
  {
    step: "STEP 3",
    title: "Find Nearby Donors",
    body: "BloodConnect searches compatible, available registered donors within a 5 km radius of the hospital using component-aware rules.",
    Icon: MapPin,
  },
  {
    step: "STEP 4",
    title: "Automatic Radius Expansion",
    body: "If responses are insufficient, search automatically expands 5 km → 10 km → 25 km while showing nearby blood banks as alternatives.",
    Icon: Radar,
  },
  {
    step: "STEP 5",
    title: "Connect and Save Lives",
    body: "Accepting donors coordinate privately with the verified hospital. Only the hospital confirms donation completion.",
    Icon: HeartHandshake,
  },
];

export default async function HomePage() {
  const store = getStore();
  const [user, stockResults, allRequests, donors, camps, institutions] =
    await Promise.all([
      getSessionUser(),
      queryPublicStock({}),
      store.listBloodRequests(),
      store.listDonorProfiles(),
      listUpcomingCamps(),
      store.listInstitutions(),
    ]);

  const isDemoMode = getBackendMode() === "demo";

  // Actual DB stock summary per blood group
  const verifiedInstitutions = institutions.filter(
    (i) => i.verificationStatus === "verified"
  );
  const groupSummary = BLOOD_GROUPS.map((bg) => {
    const rows = stockResults.filter((r) => r.bloodGroup === bg);
    const freshRows = rows.filter((r) => r.freshnessState === "available");
    const totalAvailable = freshRows.reduce(
      (sum, r) => sum + (r.availableUnits ?? 0),
      0
    );
    const latestTimestamp = rows
      .map((r) => r.lastUpdatedAt)
      .filter((t): t is string => Boolean(t))
      .sort()
      .reverse()[0];
    const hasOutdatedOnly =
      freshRows.length === 0 && rows.some((r) => r.freshnessState === "outdated");
    const state: "available" | "unavailable" | "outdated" | "unreported" =
      freshRows.length > 0
        ? "available"
        : hasOutdatedOnly
          ? "outdated"
          : rows.some((r) => r.freshnessState === "unavailable")
            ? "unavailable"
            : "unreported";

    return {
      bloodGroup: bg,
      totalAvailable,
      latestTimestamp: latestTimestamp ?? null,
      state,
    };
  });

  // Only verified active requests (privacy-safe: NO patient name, phone, or docs publicly!)
  const verifiedActiveRequests = allRequests
    .filter((r) => r.status === "matching" || r.status === "in_progress")
    .slice(0, 6);

  // Sample real blood banks preview for radius demo alternative strip & section 8
  const featuredBanks = [
    ...verifiedInstitutions.map((i) => ({
      id: i.id,
      name: i.legalName,
      district: i.city,
      state: "Karnataka",
      phone: i.contactPhone,
      source: isDemoMode ? "Demo partner" : "Verified partner",
      freshUpdatedAt:
        stockResults.find((s) => s.institutionId === i.id && s.lastUpdatedAt)
          ?.lastUpdatedAt ?? null,
    })),
    ...listOgdCentres({ state: "Karnataka", requireCoordinates: true })
      .slice(0, 3)
      .map((c) => ({
        id: c.id,
        name: c.name,
        district: c.district,
        state: c.state,
        phone: c.phone || c.helpline || "Not listed in source",
        source: "Historic dir. · Sep 2015",
        freshUpdatedAt: null,
      })),
  ].slice(0, 6);

  // Impact statistics strictly from actual database / dataset counts (zero fabricated stats)
  const impactStats = [
    {
      label: "Total Directory Listings",
      value: verifiedInstitutions.length + OGD_SOURCE_META.retainedCount,
      sublabel: `${verifiedInstitutions.length} pilot + ${OGD_SOURCE_META.retainedCount.toLocaleString("en-IN")} Sep 2015 directory`,
    },
    {
      label: "States & UTs Covered",
      value: OGD_SOURCE_META.statesCount,
      sublabel: "Across India (30/31 KA districts)",
    },
    {
      label: "Registered Voluntary Donors",
      value: donors.length,
      sublabel: "Current database count",
    },
    {
      label: "Verified Active Requests",
      value: verifiedActiveRequests.length,
      sublabel: "Hospital-verified matching requests",
    },
  ];

  const requestHref = user
    ? "/dashboard/patient"
    : "/login?role=patient&next=/dashboard/patient";

  return (
    <>
      {/* 1. Cinematic Opening Animation (once per session, skip button, reduced-motion safe) */}
      <IntroAnimation />

      {/* 2. Navigation Bar */}
      <SiteHeader user={user} />

      <main id="main-content" className="flex-1">
        {/* 3. Hero Section — What is BloodConnect? */}
        <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-[linear-gradient(180deg,#FFFFFF_0%,#FFF1F2_100%)]">
          <div className="bc-container py-10 md:py-16">
            <div className="grid items-center gap-10 lg:grid-cols-[1.02fr_1fr] lg:gap-12">
              <div className="max-w-[560px]">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#FECDD3] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#8B0015] shadow-sm">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#C8102E] animate-pulse" />
                  Hospital-Verified · Automatic Expanding-Radius Search
                </span>

                <h1 className="mt-5 text-[38px] font-extrabold leading-[1.1] tracking-[-0.03em] text-[#172033] md:text-[54px]">
                  Find Blood Faster.
                  <br />
                  <span className="text-[#C8102E]">Save Lives Together.</span>
                </h1>

                <p className="mt-5 text-[16px] leading-[1.6] text-[#475569] md:text-[18px]">
                  BloodConnect connects patients with nearby blood donors,
                  hospitals and blood banks through{" "}
                  <strong className="text-[#172033]">
                    hospital-verified requests
                  </strong>{" "}
                  and an intelligent{" "}
                  <strong className="text-[#172033]">
                    expanding-radius search system
                  </strong>{" "}
                  (5 km → 10 km → 25 km).
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link href={requestHref} className="bc-btn-primary sm:min-w-[168px]">
                    Request Blood
                  </Link>
                  <Link
                    href="/register?role=donor"
                    className="bc-btn-secondary sm:min-w-[172px]"
                  >
                    Become a Donor
                  </Link>
                  <Link
                    href="/blood-banks"
                    className="bc-btn-neutral"
                  >
                    Explore Blood Banks
                  </Link>
                </div>

                {/* Subtle ECG divider motif */}
                <div className="mt-7 flex items-center gap-3 text-[13px] font-semibold text-[#8B0015]">
                  <svg
                    viewBox="0 0 110 24"
                    className="h-5 w-20 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 12 H30 L38 12 L44 3 L52 21 L59 6 L65 14 L70 12 H110"
                      fill="none"
                      stroke="#C8102E"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>One Drop. One Connection. One Life Saved.</span>
                </div>
              </div>

              {/* Right-side interactive animated map demonstration */}
              <HeroMapIllustration />
            </div>
          </div>
        </section>

        {/* 4. How BloodConnect Works (5 connected animated steps) */}
        <section
          id="how-it-works"
          className="bc-container py-12 md:py-16"
          aria-labelledby="how-heading"
        >
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex rounded-full bg-[#FFF1F2] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#C8102E]">
              How BloodConnect Works
            </span>
            <h2
              id="how-heading"
              className="mt-3 text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[36px]"
            >
              From request to hospital-confirmed completion in 5 steps
            </h2>
          </div>

          <div className="relative mt-10 grid gap-5 md:grid-cols-5">
            {/* Connecting horizontal line on desktop */}
            <div
              className="pointer-events-none absolute left-[10%] right-[10%] top-11 hidden h-0.5 bg-gradient-to-r from-[#FECDD3] via-[#C8102E]/40 to-[#BBF7D0] md:block"
              aria-hidden="true"
            />
            {HOW_IT_WORKS_STEPS.map((item, idx) => {
              const Icon = item.Icon;
              return (
                <article
                  key={item.step}
                  className="relative flex flex-col items-start rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#C8102E]/50 hover:shadow-md"
                >
                  <div
                    className={`relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm ${
                      idx === 4 ? "bg-[#16A34A]" : "bg-[#C8102E]"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-[11px] font-extrabold uppercase tracking-wider text-[#C8102E]">
                    {item.step}
                  </p>
                  <h3 className="mt-1 text-[16px] font-bold text-[#172033]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569]">
                    {item.body}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 5. Interactive Radius Expansion Demonstration */}
        <RadiusExpansionDemo
          realBanksPreview={featuredBanks.map((b) => ({
            id: b.id,
            name: b.name,
            district: b.district,
            state: b.state,
          }))}
        />

        {/* 6. Blood Groups and Blood Components */}
        <BloodComponentsSection groupSummary={groupSummary} />

        {/* 7. Verified Active Blood Requests (privacy-safe — zero patient PII publicly) */}
        <section
          className="border-y border-[#E5E7EB] bg-white py-12 md:py-16"
          aria-labelledby="active-requests-heading"
        >
          <div className="bc-container">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <span className="inline-flex rounded-full bg-[#F0FDF4] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#15803D]">
                  Hospital-Verified Requests
                </span>
                <h2
                  id="active-requests-heading"
                  className="mt-3 text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[34px]"
                >
                  Verified Active Blood Requests
                </h2>
                <p className="mt-1.5 text-[14px] text-[#475569]">
                  Patient names, phone numbers, and supporting medical documents
                  are never displayed publicly. Sign in as a donor or hospital to
                  coordinate securely.
                </p>
              </div>
              <Link href={requestHref} className="bc-btn-primary !min-h-[42px] !text-[14px]">
                Request Blood
              </Link>
            </div>

            {verifiedActiveRequests.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-8 text-center">
                <p className="text-[16px] font-bold text-[#172033]">
                  No verified active blood requests at this moment.
                </p>
                <p className="mt-1 text-[14px] text-[#475569]">
                  Submit a request to begin hospital verification and matching.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {verifiedActiveRequests.map((req) => {
                  const badge = requestStatusToBadge(req.status);
                  return (
                    <article
                      key={req.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-xl bg-[#FFF1F2] px-3 py-1 text-[20px] font-extrabold text-[#C8102E]">
                            {req.bloodGroupUnknown
                              ? "TBD"
                              : formatBloodGroup(req.bloodGroup)}
                          </span>
                          <StatusBadge
                            variant={badge.variant}
                            label={badge.label}
                            className="!text-[11px] !px-2.5 !py-0.5"
                          />
                        </div>
                        <p className="mt-3 text-[15px] font-bold text-[#172033]">
                          {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)}{" "}
                          · {req.unitsRequested} unit{req.unitsRequested === 1 ? "" : "s"}
                        </p>
                        <p className="mt-1 text-[13px] text-[#475569]">
                          {req.hospitalName} · {req.locality}
                        </p>
                        <p className="mt-1 text-[12px] text-[#64748B]">
                          Radius: <strong>{req.currentRadiusKm} km</strong> · Urgency:{" "}
                          <strong className="uppercase">{req.urgency}</strong> · Needed{" "}
                          {formatDateOnly(req.neededByDate)}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-[13px]">
                        <span className="font-mono text-[12px] text-[#64748B]">
                          {req.id}
                        </span>
                        <Link
                          href={user ? `/requests/${req.id}` : `/login?role=donor&next=/requests/${req.id}`}
                          className="font-bold text-[#C8102E] hover:underline"
                        >
                          Respond / Track →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 8. Nearby Blood Banks and Stock Availability */}
        <section
          className="bc-container py-12 md:py-16"
          aria-labelledby="banks-heading"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2
                id="banks-heading"
                className="text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[34px]"
              >
                Nearby Blood Banks &amp; Stock Availability
              </h2>
              <p className="mt-1.5 text-[15px] text-[#475569]">
                Search across {OGD_SOURCE_META.statesCount} Indian States &amp; UTs.
                Historic Sep 2015 entries stay marked stock unreported; live
                partner updates always display timestamps.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/find-blood" className="bc-btn-primary !min-h-[42px] !text-[14px]">
                Open Find Blood Map
              </Link>
              <Link href="/blood-banks" className="bc-btn-neutral !min-h-[42px] !text-[14px]">
                All-India Directory
              </Link>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {featuredBanks.map((bank) => (
              <article
                key={bank.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#C8102E]">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      bank.source.includes("Historic")
                        ? "bg-[#FFFBEB] text-[#92400E]"
                        : "bg-[#F0FDF4] text-[#15803D]"
                    }`}
                  >
                    {bank.source}
                  </span>
                </div>
                <h3 className="mt-3 text-[16px] font-bold text-[#172033]">
                  {bank.name}
                </h3>
                <p className="mt-1 text-[13px] text-[#475569]">
                  {bank.district}, {bank.state}
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#64748B]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {bank.freshUpdatedAt
                    ? `Updated ${formatRelativeTime(bank.freshUpdatedAt)}`
                    : "Stock unreported — confirm by phone"}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* 9. Upcoming Blood Donation Camps */}
        <section
          className="border-y border-[#E5E7EB] bg-white py-12 md:py-16"
          aria-labelledby="camps-heading"
        >
          <div className="bc-container">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h2
                  id="camps-heading"
                  className="text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[34px]"
                >
                  Upcoming Blood Donation Camps
                </h2>
                <p className="mt-1.5 text-[15px] text-[#475569]">
                  Verified drives published by hospitals, blood banks, or admins.
                </p>
              </div>
              <Link href="/camps" className="bc-btn-secondary !min-h-[42px] !text-[14px]">
                View All Camps
              </Link>
            </div>

            {camps.length === 0 ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-6">
                <div className="flex items-start gap-3 max-w-2xl">
                  <Calendar className="mt-1 h-5 w-5 shrink-0 text-[#C8102E]" aria-hidden="true" />
                  <div>
                    <p className="text-[15px] font-bold text-[#172033]">
                      No local camps scheduled in BloodConnect right now
                    </p>
                    <p className="text-[13px] text-[#475569]">
                      We never display invented camp schedules. Check official
                      statewide drives on e-RaktKosh or register as a voluntary
                      donor to get notified.
                    </p>
                  </div>
                </div>
                <a
                  href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bc-btn-neutral !min-h-[42px] !text-[13px]"
                >
                  Official e-RaktKosh Camps
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {camps.slice(0, 3).map((camp) => (
                  <article
                    key={camp.id}
                    className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-5"
                  >
                    <p className="text-[12px] font-bold text-[#C8102E]">
                      {formatDateOnly(camp.campDate)} · {camp.startTime}–{camp.endTime}
                    </p>
                    <h3 className="mt-1 text-[16px] font-bold text-[#172033]">
                      {camp.title}
                    </h3>
                    <p className="mt-1 text-[13px] text-[#475569]">
                      {camp.venue}, {camp.district}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 10. Why Choose BloodConnect? */}
        <section className="bc-container py-12 md:py-16" aria-labelledby="why-heading">
          <h2
            id="why-heading"
            className="text-center text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[36px]"
          >
            Why Choose BloodConnect?
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                Icon: ShieldCheck,
                title: "Hospital-Verified Requests",
                desc: "Every patient request starts as Pending Hospital Verification so only authentic clinical needs trigger donor alerts.",
              },
              {
                Icon: Radar,
                title: "Auto Expanding Radius",
                desc: "Starts at 5 km and automatically widens to 10 km → 25 km if more responses are needed, stopping once met.",
              },
              {
                Icon: Lock,
                title: "Privacy & Consent First",
                desc: "No donor pins or phone numbers are public. Contact shares only after acceptance and closes automatically upon completion.",
              },
              {
                Icon: UserCheck,
                title: "Component-Specific Rules",
                desc: "PRBC, Whole Blood, Platelets, FFP, and Cryoprecipitate never share one-size-fits-all compatibility logic.",
              },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
                >
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#C8102E]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-[17px] font-bold text-[#172033]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#475569]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 11. Impact Statistics (actual DB values only) */}
        <section
          className="border-y border-[#E5E7EB] bg-[#F8FAFC] py-12 md:py-16"
          aria-labelledby="stats-heading"
        >
          <div className="bc-container">
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <h2
                id="stats-heading"
                className="text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[34px]"
              >
                Transparent Platform Coverage
              </h2>
              <p className="mt-1.5 text-[14px] text-[#475569]">
                Live counts read directly from BloodConnect&apos;s database and
                integrated directory — zero fabricated figures.
              </p>
            </div>
            <ImpactCounters stats={impactStats} />
          </div>
        </section>

        {/* 12. Frequently Asked Questions */}
        <section className="bc-container py-12 md:py-16" aria-labelledby="faq-heading">
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="text-center">
              <h2
                id="faq-heading"
                className="text-[28px] font-extrabold tracking-[-0.02em] text-[#172033] md:text-[34px]"
              >
                Frequently Asked Questions
              </h2>
            </div>
            <FaqAccordion />
          </div>
        </section>

        {/* 13. Become a Donor Call-to-Action */}
        <section className="bc-container pb-14">
          <div className="overflow-hidden rounded-3xl bg-[linear-gradient(125deg,#8B0015_0%,#C8102E_58%,#E11D48_100%)] p-8 text-white shadow-xl md:p-12">
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Voluntary · Private · Consent-Based
                </span>
                <h2 className="mt-3 text-[28px] font-extrabold leading-tight md:text-[38px]">
                  Be the connection someone is waiting for.
                </h2>
                <p className="mt-2 text-[15px] text-white/90 md:text-[16px]">
                  Complete a quick preliminary eligibility check (English or
                  Kannada) and register as a voluntary donor. Control your
                  availability anytime — your contact stays private until you
                  say yes.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/register?role=donor"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white px-6 text-[15px] font-bold text-[#C8102E] shadow transition-transform hover:scale-[1.02]"
                >
                  Become a Donor
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/eligibility"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-white/60 px-5 text-[15px] font-semibold text-white hover:bg-white/10"
                >
                  Check Eligibility
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 14. Footer */}
      <SiteFooter />
    </>
  );
}
