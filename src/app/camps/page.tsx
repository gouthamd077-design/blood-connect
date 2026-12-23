import Link from "next/link";
import { Calendar, Clock, ExternalLink, MapPin, Phone, ShieldCheck } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { listUpcomingCamps } from "@/lib/services/camps-service";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { formatDateOnly } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Blood Donation Camps" };

export default async function DonationCampsPage() {
  const [user, camps] = await Promise.all([
    getSessionUser(),
    listUpcomingCamps(),
  ]);

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-3 py-1 text-[13px] font-semibold text-[#C8102E]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Verified Community Drives
            </span>
            <h1 className="mt-3 text-[32px] font-extrabold tracking-[-0.025em] text-[#172033] md:text-[40px]">
              Upcoming blood donation camps
            </h1>
            <p className="mt-2 text-[16px] text-[#526074]">
              Only verified drives submitted by approved hospitals, blood banks,
              or administrators appear here. We never list invented camp dates.
            </p>
          </div>
          <a
            href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
            target="_blank"
            rel="noopener noreferrer"
            className="bc-btn-neutral !min-h-[44px] shrink-0"
          >
            Official e-RaktKosh camps
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        {camps.length === 0 ? (
          <section className="bc-card mt-8 bg-white p-8 text-center md:p-12">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF1F2] text-[#C8102E]">
              <Calendar className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-[22px] font-bold text-[#172033]">
              No upcoming camps published in BloodConnect yet
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-[15px] text-[#526074]">
              You can check official statewide blood donation camp schedules on
              the Ministry of Health&apos;s e-RaktKosh portal, or register as a
              voluntary donor to receive nearby verified emergency requests.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a
                href="https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
                target="_blank"
                rel="noopener noreferrer"
                className="bc-btn-primary"
              >
                View camps on e-RaktKosh
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link href="/register?role=donor" className="bc-btn-secondary">
                Become a voluntary donor
              </Link>
              <Link href="/eligibility" className="bc-btn-neutral">
                Check eligibility first
              </Link>
            </div>
          </section>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {camps.map((camp) => (
              <article key={camp.id} className="bc-card bg-white p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[20px] font-bold text-[#172033]">
                      {camp.title}
                    </h2>
                    <p className="text-[14px] text-[#526074]">
                      Organized by {camp.organizerName}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[12px] font-semibold text-[#15803D]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified
                  </span>
                </div>
                <div className="space-y-1.5 text-[14px] text-[#526074]">
                  <p className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#C8102E]" aria-hidden="true" />
                    <strong className="text-[#172033]">
                      {formatDateOnly(camp.campDate)}
                    </strong>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#526074]" aria-hidden="true" />
                    {camp.startTime} – {camp.endTime}
                  </p>
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 text-[#C8102E]" aria-hidden="true" />
                    {camp.venue} · {camp.district}, {camp.state}
                  </p>
                  {camp.contactPhone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-[#526074]" aria-hidden="true" />
                      <a
                        href={`tel:${camp.contactPhone.replace(/\s+/g, "")}`}
                        className="font-semibold text-[#172033] hover:text-[#C8102E]"
                      >
                        {camp.contactPhone}
                      </a>
                    </p>
                  )}
                </div>
                {camp.notes && (
                  <p className="text-[13px] text-[#526074]">{camp.notes}</p>
                )}
                {camp.registrationUrl && (
                  <a
                    href={camp.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#C8102E] hover:underline"
                  >
                    Camp registration details
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
