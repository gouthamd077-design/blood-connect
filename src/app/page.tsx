import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { queryPublicStock } from "@/lib/services/stock-service";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { StatusBadge, stockFreshnessToBadge } from "@/components/StatusBadge";
import { BLOOD_GROUPS, formatBloodGroup } from "@/lib/domain/blood";
import { formatRelativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, stockResults] = await Promise.all([
    getSessionUser(),
    queryPublicStock({}),
  ]);

  // Summarize actual reported stock strictly from server records (never invented counters)
  const verifiedInstIds = new Set(stockResults.map((r) => r.institutionId));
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
    const state =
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
      centresWithFreshStock: freshRows.length,
      latestTimestamp: latestTimestamp ?? null,
      state,
    };
  });

  return (
    <>
      <SiteHeader user={user} />

      <main id="main-content" className="flex-1">
        {/* Hero Card matching PRD Page 1 */}
        <section className="bc-container pt-8 pb-10 md:pt-12 md:pb-14">
          <div className="bc-card-elevated overflow-hidden bg-white px-6 py-8 md:px-12 md:py-12">
            <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
              <div className="max-w-[540px]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAE8EC] px-3.5 py-1 text-[13px] font-semibold text-[#BE2142]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  Mandya, Karnataka
                </span>

                <h1 className="mt-5 text-[36px] font-extrabold leading-[1.14] tracking-[-0.025em] text-[#19283E] md:text-[56px] md:leading-[1.107]">
                  Every Drop Counts.
                  <br />
                  <span className="text-[#BE2142]">Every Life Matters.</span>
                </h1>

                <p className="mt-5 max-w-[460px] text-[16px] leading-[1.56] text-[#526074] md:text-[18px]">
                  Connecting voluntary blood donors, patients, hospitals and
                  blood banks through one intelligent platform.
                </p>

                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link href="/find-blood" className="bc-btn-primary sm:min-w-[168px]">
                    Find blood
                  </Link>
                  <Link
                    href="/register?role=donor"
                    className="bc-btn-secondary sm:min-w-[184px]"
                  >
                    Become a donor
                  </Link>
                </div>

                <p className="mt-7 text-[14px] font-semibold text-[#751D29]">
                  Need urgent care? Contact your hospital directly.
                </p>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-[#E5E0D8] bg-[#EFECE6] aspect-[4/3]">
                <Image
                  src="/images/nurse-hero.jpg"
                  alt="Smiling nurse in teal scrubs holding a blood unit bag inside a bright clinic blood centre"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 520px"
                  className="object-cover object-top"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Public Reported Stock Snapshot (No sign-in required) */}
        <section className="bc-container py-8 md:py-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-[26px] font-bold leading-[1.25] tracking-[-0.02em] text-[#19283E] md:text-[32px]">
                Reported blood stock near Mandya
              </h2>
              <p className="mt-1.5 text-[15px] text-[#526074]">
                Showing units from {verifiedInstIds.size} verified centre
                {verifiedInstIds.size === 1 ? "" : "s"} with timestamps. Check
                directly with the blood bank before travelling.
              </p>
            </div>
            <Link
              href="/find-blood"
              className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#BE2142] hover:underline"
            >
              Search by locality & map
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 md:gap-4">
            {groupSummary.map((item) => {
              const badge = stockFreshnessToBadge(item.state);
              return (
                <Link
                  key={item.bloodGroup}
                  href={`/find-blood?group=${encodeURIComponent(item.bloodGroup)}`}
                  className="bc-card flex flex-col justify-between p-4 transition-colors hover:border-[#BE2142]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[24px] font-extrabold text-[#19283E]">
                      {formatBloodGroup(item.bloodGroup)}
                    </span>
                    <span className="text-right text-[20px] font-bold text-[#19283E]">
                      {item.state === "unreported" ? "—" : item.totalAvailable}
                      <span className="block text-[11px] font-medium text-[#526074]">
                        {item.state === "available"
                          ? "fresh units"
                          : "fresh units"}
                      </span>
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <StatusBadge
                      variant={badge.variant}
                      label={badge.label}
                      className="!text-[12px] !px-2.5 !py-0.5"
                    />
                    <p className="flex items-center gap-1 text-[12px] text-[#526074]">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatRelativeTime(item.latestTimestamp)}</span>
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Closing the coordination gap */}
        <section className="bc-container py-8 md:py-12">
          <div className="max-w-2xl">
            <h2 className="text-[26px] font-bold leading-[1.25] tracking-[-0.02em] text-[#19283E] md:text-[32px]">
              Built to close the coordination gap
            </h2>
            <p className="mt-2 text-[16px] text-[#526074]">
              A forwarded request can stay in circulation long after it closes.
              BloodConnect keeps each request structured from creation to
              hospital-confirmed closure.
            </p>
          </div>

          <div className="mt-7 grid gap-5 md:grid-cols-3">
            <div className="bc-card p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FAE8EC] text-[#BE2142]">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-[18px] font-bold text-[#19283E]">
                One status per request
              </h3>
              <p className="mt-2 text-[15px] text-[#526074]">
                Track every request under one live status with duplicate review
                and staged radius expansion from 5 km to 10 km to 25 km.
              </p>
            </div>

            <div className="bc-card p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF2DC] text-[#734809]">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-[18px] font-bold text-[#19283E]">
                Timestamped availability
              </h3>
              <p className="mt-2 text-[15px] text-[#526074]">
                Donor availability expires after 24 hours unless reconfirmed.
                Blood stock always displays when the centre last updated it.
              </p>
            </div>

            <div className="bc-card p-6">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F5ED] text-[#115E36]">
                <XCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-[18px] font-bold text-[#19283E]">
                Stop alerts on closure
              </h3>
              <p className="mt-2 text-[15px] text-[#526074]">
                Contact details are shared only after donor acceptance. Once a
                request closes or expires, alerts stop and contact access ends.
              </p>
            </div>
          </div>
        </section>

        {/* Next steps banner */}
        <section className="bc-container py-6 md:py-10">
          <div className="bc-card grid gap-6 bg-white p-6 md:grid-cols-2 md:items-center md:p-10">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#18834B]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Voluntary & consent-based
              </span>
              <h2 className="mt-2 text-[24px] font-bold text-[#19283E] md:text-[28px]">
                Check basic eligibility in English or Kannada
              </h2>
              <p className="mt-2 text-[15px] text-[#526074]">
                Watch a short illustrated guide and complete the preliminary
                questionnaire before registering as a donor. Final screening
                always happens at the healthcare facility.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <Link href="/eligibility" className="bc-btn-primary">
                Start eligibility guide
              </Link>
              <Link href="/how-it-works" className="bc-btn-neutral">
                How it works
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
