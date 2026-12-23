import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Droplet,
  ExternalLink,
  Heart,
  MapPin,
  Radar,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { OGD_SOURCE_META } from "@/lib/db/ogd-directory";
import { formatBloodGroup, getBloodComponentLabel } from "@/lib/domain/blood";
import { getGreetingByHour } from "@/lib/i18n/translations";
import { listUpcomingCamps } from "@/lib/services/camps-service";
import { formatDateOnly } from "@/lib/format";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { IntroAnimation } from "@/components/IntroAnimation";
import { HeroMapIllustration } from "@/components/HeroMapIllustration";
import { RadiusExpansionDemo } from "@/components/RadiusExpansionDemo";
import { ImpactCounters } from "@/components/ImpactCounters";
import { StatusBadge, requestStatusToBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const store = getStore();
  const [user, allRequests, donors, camps, institutions, donations] =
    await Promise.all([
      getSessionUser(),
      store.listBloodRequests(),
      store.listDonorProfiles(),
      listUpcomingCamps(),
      store.listInstitutions(),
      store.listDonationRecords(),
    ]);

  const verifiedHospitals = institutions.filter(
    (i) => i.verificationStatus === "verified" && i.type === "hospital"
  );
  const verifiedBloodBanks = institutions.filter(
    (i) => i.verificationStatus === "verified" && i.type === "blood_bank"
  );
  const completedDonations = donations.filter((d) => d.status === "verified").length;
  const fulfilledRequests = allRequests.filter((r) => r.status === "fulfilled").length;

  // My active requests (prioritising critical/emergency first, hidden when empty)
  const myActiveRequests = user
    ? allRequests
        .filter(
          (r) =>
            r.requesterUid === user.uid &&
            r.status !== "fulfilled" &&
            r.status !== "cancelled" &&
            r.status !== "rejected" &&
            r.status !== "expired"
        )
        .sort((a, b) => {
          const rank = (u: string) =>
            u === "critical" || u === "emergency" ? 0 : u === "urgent" ? 1 : 2;
          return rank(a.urgency) - rank(b.urgency);
        })
        .slice(0, 3)
    : [];

  // Nearby hospital-verified emergency requests (privacy-safe: NO patient name, phone, or docs)
  const verifiedEmergencyRequests = allRequests
    .filter((r) => r.status === "matching" || r.status === "in_progress")
    .slice(0, 4);

  const greeting = getGreetingByHour("en");
  const firstName = user?.displayName.split(" ")[0] ?? "";
  const donateHref =
    user?.role === "donor" ? "/dashboard/donor" : "/donate";

  // Actual DB impact statistics (zero fabricated numbers!)
  const impactStats = [
    {
      label: "Registered Donors",
      value: donors.length,
      sublabel: "Actual database count",
    },
    {
      label: "Verified Hospitals",
      value: verifiedHospitals.length,
      sublabel: "Approved in BloodConnect",
    },
    {
      label: "Blood Banks Listed",
      value: verifiedBloodBanks.length + OGD_SOURCE_META.retainedCount,
      sublabel: `${OGD_SOURCE_META.statesCount} States & UTs directory`,
    },
    {
      label: "Completed Donations & Fulfilled",
      value: completedDonations + fulfilledRequests,
      sublabel: `${completedDonations} verified · ${fulfilledRequests} fulfilled`,
    },
  ];

  return (
    <>
      {/* MODULE 1: Cinematic Opening Animation (session-once, skip, reduced-motion safe) */}
      <IntroAnimation />

      {/* Header Navigation */}
      <SiteHeader user={user} />

      <main id="main-content" className="flex-1 bg-[#F8FAFC]">
        {/* SECTION 1 — Personalised Dashboard Top Bar */}
        <section className="border-b border-[#E2E8F0] bg-white">
          <div className="bc-container flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <h1 className="text-[20px] font-extrabold tracking-[-0.02em] text-[#0F172A] sm:text-[24px]">
                {user ? `${greeting}, ${firstName}!` : "Welcome to BloodConnect"}
              </h1>
              <p className="text-[13px] text-[#64748B]">
                Every drop can make a difference.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/find-blood"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-semibold text-[#0F172A] hover:border-[#DC2626]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                Select location
              </Link>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#DC2626]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/profile"
                aria-label="User profile"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FEF2F2] text-[13px] font-extrabold text-[#DC2626]"
              >
                {firstName ? firstName.charAt(0).toUpperCase() : "G"}
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 2 — Short Platform Introduction */}
        <section className="bc-container pt-6 pb-4">
          <div className="grid items-center gap-6 overflow-hidden rounded-3xl border border-[#FECACA] bg-[linear-gradient(135deg,#FFFFFF_0%,#FEF2F2_100%)] p-5 sm:p-7 lg:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#B91C1C] shadow-sm">
                <Radar className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                Hybrid Stock + Expanding Radius (5 → 10 → 25 km)
              </span>
              <h2 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#0F172A] sm:text-[38px]">
                Find Blood. Connect Donors.{" "}
                <span className="text-[#DC2626]">Save Lives.</span>
              </h2>
              <p className="max-w-xl text-[15px] leading-relaxed text-[#475569]">
                Search nearby blood banks, connect with available donors and
                track hospital-verified blood requests from one platform.
              </p>
            </div>
            <div className="hidden lg:block">
              <HeroMapIllustration />
            </div>
          </div>
        </section>

        {/* SECTION 3 — Primary Services (2x2 mobile grid, 4x1 desktop) */}
        <section
          className="bc-container py-5"
          aria-labelledby="primary-services-heading"
        >
          <h2 id="primary-services-heading" className="sr-only">
            Primary Services
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {/* CARD 1 — REQUEST BLOOD (Most prominent) */}
            <Link
              href="/request-blood"
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-[linear-gradient(145deg,#B91C1C_0%,#DC2626_100%)] p-4 text-white shadow-lg transition-transform hover:-translate-y-0.5 sm:p-6"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <p className="text-[15px] font-extrabold uppercase tracking-wide sm:text-[17px]">
                  Request Blood
                </p>
                <p className="mt-1 text-[12px] text-white/90 sm:text-[13px]">
                  Find blood banks and nearby available donors.
                </p>
              </div>
            </Link>

            {/* CARD 2 — DONATE BLOOD (Criteria Check Required First!) */}
            <Link
              href={donateHref}
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#DC2626] sm:p-6"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
                <Heart className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <p className="text-[15px] font-extrabold uppercase tracking-wide text-[#0F172A] sm:text-[17px]">
                  Donate Blood
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] sm:text-[13px]">
                  Pass eligibility criteria and respond to verified requests.
                </p>
              </div>
            </Link>

            {/* CARD 3 — BLOOD BANKS */}
            <Link
              href="/blood-banks"
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#DC2626] sm:p-6"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
                <Building2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <p className="text-[15px] font-extrabold uppercase tracking-wide text-[#0F172A] sm:text-[17px]">
                  Blood Banks
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] sm:text-[13px]">
                  Check blood stock and locate nearby blood banks.
                </p>
              </div>
            </Link>

            {/* CARD 4 — DONATION CAMPS */}
            <Link
              href="/camps"
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#16A34A] sm:p-6"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDF4] text-[#16A34A]">
                <Calendar className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <p className="text-[15px] font-extrabold uppercase tracking-wide text-[#0F172A] sm:text-[17px]">
                  Donation Camps
                </p>
                <p className="mt-1 text-[12px] text-[#64748B] sm:text-[13px]">
                  Discover and register for nearby blood donation camps.
                </p>
              </div>
            </Link>
          </div>

          {/* Interactive Mandya Demo Callout */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDBA74] bg-[linear-gradient(90deg,#FFF7ED_0%,#FEF2F2_100%)] px-5 py-4">
            <div className="space-y-0.5">
              <span className="inline-flex rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                Demo Mode · Fictional Mandya Data
              </span>
              <p className="text-[15px] font-extrabold text-[#0F172A]">
                Explore the Interactive Mandya Donor Map (5 → 10 → 25 km)
              </p>
              <p className="text-[13px] text-[#475569]">
                4 fictional donors, 3 blood banks, 2 hospitals, 2 camps, simple
                blood component cards &amp; role switcher — no login required.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/demo?step=6"
                className="bc-btn-primary !min-h-[42px] !px-4 !text-[13px]"
              >
                Open Interactive Map
              </Link>
              <Link
                href="/demo?role=donor"
                className="bc-btn-neutral !min-h-[42px] !px-4 !text-[13px]"
              >
                Try Donor View
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 4 — MY ACTIVE REQUESTS (hidden when user has no active requests) */}
        {myActiveRequests.length > 0 && (
          <section className="bc-container py-5" aria-labelledby="my-active-heading">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 id="my-active-heading" className="text-[20px] font-extrabold text-[#0F172A]">
                My Active Requests
              </h2>
              <Link href="/my-requests" className="text-[13px] font-bold text-[#DC2626] hover:underline">
                View all →
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {myActiveRequests.map((req) => {
                const badge = requestStatusToBadge(req.status);
                const isCritical = req.urgency === "critical" || req.urgency === "emergency";
                return (
                  <article
                    key={req.id}
                    className={`rounded-2xl border bg-white p-4 shadow-sm ${
                      isCritical ? "border-[#DC2626] ring-1 ring-[#DC2626]/20" : "border-[#E2E8F0]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-0.5 text-[16px] font-extrabold text-[#DC2626]">
                        {req.bloodGroupUnknown ? "TBD" : formatBloodGroup(req.bloodGroup)}
                      </span>
                      <StatusBadge variant={badge.variant} label={badge.label} className="!text-[11px] !px-2 !py-0.5" />
                    </div>
                    <p className="mt-2 text-[14px] font-bold text-[#0F172A]">
                      {req.hospitalName}
                    </p>
                    <p className="text-[12px] text-[#64748B]">
                      {req.unitsRequested} unit(s) · {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)} · Radius {req.currentRadiusKm} km
                    </p>
                    <Link
                      href={`/requests/${req.id}`}
                      className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-[#DC2626] hover:underline"
                    >
                      Track Request
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 5 — VERIFIED EMERGENCY REQUESTS (privacy-safe) */}
        <section className="bc-container py-6" aria-labelledby="verified-emerg-heading">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <h2 id="verified-emerg-heading" className="text-[22px] font-extrabold text-[#0F172A]">
                Verified Emergency Requests
              </h2>
              <p className="text-[13px] text-[#64748B]">
                Hospital-approved needs only. Patient identity and phone stay
                private. Pass eligibility criteria before accepting to donate.
              </p>
            </div>
            <Link href="/eligibility" className="text-[13px] font-bold text-[#DC2626] hover:underline">
              Check donor eligibility →
            </Link>
          </div>

          {verifiedEmergencyRequests.length === 0 ? (
            <div className="bc-card bg-white p-6 text-center text-[14px] text-[#64748B]">
              No active hospital-verified emergency requests right now.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {verifiedEmergencyRequests.map((req) => (
                <article
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[18px] font-extrabold text-[#DC2626]">
                      {req.bloodGroupUnknown ? "?" : formatBloodGroup(req.bloodGroup)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-bold text-[#0F172A]">
                        {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)} ·{" "}
                        {req.unitsRequested} unit{req.unitsRequested === 1 ? "" : "s"}
                      </p>
                      <p className="truncate text-[13px] text-[#64748B]">
                        {req.hospitalName} · {req.locality} ·{" "}
                        <strong className="uppercase text-[#B91C1C]">{req.urgency}</strong>
                      </p>
                    </div>
                  </div>
                  <Link
                    href={user?.role === "donor" ? `/requests/${req.id}` : "/eligibility"}
                    className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Respond
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 6 — UPCOMING DONATION CAMPS */}
        <section className="bc-container py-6" aria-labelledby="upcoming-camps-heading">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 id="upcoming-camps-heading" className="text-[22px] font-extrabold text-[#0F172A]">
              Upcoming Donation Camps
            </h2>
            <Link href="/camps" className="text-[13px] font-bold text-[#DC2626] hover:underline">
              Explore all camps →
            </Link>
          </div>

          {camps.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
                <p className="text-[14px] text-[#475569]">
                  No verified local camps posted yet — check official drives on
                  e-RaktKosh. We never display fabricated camp dates.
                </p>
              </div>
              <a
                href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
                target="_blank"
                rel="noopener noreferrer"
                className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
              >
                Official e-RaktKosh Camps
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {camps.slice(0, 3).map((camp) => (
                <article key={camp.id} className="bc-card bg-white p-5 space-y-1.5">
                  <p className="text-[12px] font-bold text-[#16A34A]">
                    {formatDateOnly(camp.campDate)} · {camp.startTime}–{camp.endTime}
                  </p>
                  <h3 className="text-[16px] font-bold text-[#0F172A]">{camp.title}</h3>
                  <p className="text-[13px] text-[#64748B]">
                    {camp.venue}, {camp.district}
                  </p>
                  <Link href="/camps" className="inline-block pt-1 text-[13px] font-bold text-[#DC2626] hover:underline">
                    Register →
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 7 — HOW BLOODCONNECT WORKS + Interactive Radius Expansion */}
        <section className="bc-container py-6" aria-labelledby="how-simple-heading">
          <h2 id="how-simple-heading" className="text-[22px] font-extrabold text-[#0F172A] mb-4">
            How BloodConnect Works
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: "1", t: "Submit a blood request", d: "Add hospital, blood group, component, and units.", Icon: Droplet },
              { n: "2", t: "Hospital verifies requirement", d: "Only authorised hospitals trigger donor alerts.", Icon: ShieldCheck },
              { n: "3", t: "Search banks & nearby donors", d: "Hybrid inventory + 5 → 10 → 25 km matching.", Icon: Radar },
              { n: "4", t: "Coordinate & complete", d: "Hospital confirms safe completion & closes alerts.", Icon: UserCheck },
            ].map(({ n, t, d, Icon }) => (
              <div key={n} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[12px] font-extrabold text-[#94A3B8]">STEP {n}</span>
                </div>
                <h3 className="mt-3 text-[15px] font-bold text-[#0F172A]">{t}</h3>
                <p className="mt-1 text-[13px] text-[#64748B]">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <RadiusExpansionDemo />

        {/* SECTION 8 — COMMUNITY IMPACT (strictly actual database values) */}
        <section className="bc-container pb-12" aria-labelledby="impact-heading">
          <div className="mb-5 text-center">
            <h2 id="impact-heading" className="text-[24px] font-extrabold text-[#0F172A]">
              Community Impact (Live Database Counts)
            </h2>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Real database records only — zero fabricated statistics.
            </p>
          </div>
          <ImpactCounters stats={impactStats} />
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
