import Link from "next/link";
import { Clock, MapPin, Phone } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { MANDYA_CENTER, haversineKm } from "@/lib/domain/blood";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nearby Blood Banks" };

export default async function BloodBanksPage() {
  const [user, institutions] = await Promise.all([
    getSessionUser(),
    getStore().listInstitutions(),
  ]);

  const verified = institutions
    .filter((i) => i.verificationStatus === "verified")
    .map((i) => ({ ...i, distanceKm: haversineKm(MANDYA_CENTER, i.location) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <div className="max-w-2xl">
          <h1 className="text-[32px] font-extrabold tracking-[-0.02em] text-[#19283E] md:text-[40px]">
            Nearby blood banks & hospitals
          </h1>
          <p className="mt-2 text-[16px] text-[#526074]">
            Verified institutions currently listed in the Mandya pilot directory.
            Pending or rejected registrations are excluded from public listings.
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {verified.map((inst) => (
            <article key={inst.id} className="bc-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-[20px] font-bold text-[#19283E]">
                  {inst.legalName}
                </h2>
                <StatusBadge variant="verified" label="Verified listing" />
              </div>

              <div className="mt-4 space-y-2 text-[15px] text-[#526074]">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#BE2142]" aria-hidden="true" />
                  <span>
                    {inst.address} ({inst.distanceKm} km from Mandya centre)
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0 text-[#526074]" aria-hidden="true" />
                  <a
                    href={`tel:${inst.contactPhone.replace(/\s+/g, "")}`}
                    className="font-semibold text-[#19283E] hover:text-[#BE2142]"
                  >
                    {inst.contactPhone}
                  </a>
                </p>
                {inst.hours && (
                  <p className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-[#526074]" aria-hidden="true" />
                    <span>{inst.hours}</span>
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/find-blood"
                  className="bc-btn-secondary !min-h-[42px] !text-[14px]"
                >
                  View reported stock
                </Link>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-10 bc-card bg-[#FCFBF9] p-6">
          <h2 className="text-[18px] font-bold text-[#19283E]">
            Operate a licensed hospital or blood bank in Mandya?
          </h2>
          <p className="mt-1.5 text-[15px] text-[#526074]">
            Register your facility for verification. Stock publishing and clinical
            verification stay disabled until an administrator approves your
            submitted details.
          </p>
          <div className="mt-4">
            <Link href="/register?role=hospital" className="bc-btn-primary">
              Register institution
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
