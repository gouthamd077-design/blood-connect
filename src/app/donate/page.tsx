import Link from "next/link";
import { Heart, MapPin, ShieldCheck, UserPlus } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { LiveBloodRequestsClient } from "@/components/LiveBloodRequestsClient";
import { DemoBloodRequestsSection } from "@/components/DemoBloodRequestsSection";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Donate Blood — BloodConnect",
};

export default async function DonateBloodPage() {
  const user = await getSessionUser();
  const store = getStore();
  const [donorProfile, screening] = user
    ? await Promise.all([
        store.getDonorProfile(user.uid),
        store.listScreeningRecords(user.uid),
      ])
    : [null, []];

  const hasDonorProfile = Boolean(donorProfile);
  const passedEligibility =
    donorProfile?.screeningStatus === "basic_criteria_satisfied" ||
    screening.some((s) => s.outcome === "basic_criteria_satisfied");

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12 space-y-8">
        <div className="rounded-3xl border border-[#FECACA] bg-[linear-gradient(135deg,#FFFFFF_0%,#FEF2F2_100%)] p-6 md:p-8 space-y-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
              <Heart className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-[28px] font-extrabold tracking-[-0.025em] text-[#0F172A] md:text-[34px]">
                Donate Blood
              </h1>
              <p className="text-[15px] text-[#475569]">
                One account can both donate blood and request blood. Choose an
                option below or respond to a live hospital-verified request.
              </p>
            </div>
          </div>

          {/* Exactly two primary Donate Blood options */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              href={hasDonorProfile ? "/dashboard/donor" : "/eligibility"}
              className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-[#DC2626] bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center gap-3.5">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DC2626] text-white">
                  <UserPlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-[18px] font-extrabold text-[#0F172A]">
                    {hasDonorProfile ? "Open Donor Dashboard" : "Register as a Donor"}
                  </h2>
                  <p className="text-[13px] text-[#64748B]">
                    {hasDonorProfile
                      ? "Manage availability, incoming alerts, and edit donor details."
                      : "Complete voice-assisted eligibility check, then register your profile."}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-[13px] font-bold text-[#DC2626]">→</span>
            </Link>

            <a
              href="#nearby-requests"
              className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-[#E2E8F0] bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#16A34A] hover:shadow-md"
            >
              <div className="flex items-center gap-3.5">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F0FDF4] text-[#16A34A]">
                  <MapPin className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-[18px] font-extrabold text-[#0F172A]">
                    View Nearby Blood Requests
                  </h2>
                  <p className="text-[13px] text-[#64748B]">
                    Browse live hospital-verified requests filtered by blood group &amp; radius.
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-[13px] font-bold text-[#16A34A]">↓</span>
            </a>
          </div>
        </div>

        {/* Live Shared-Database Blood Requests */}
        <LiveBloodRequestsClient
          isSignedIn={Boolean(user)}
          hasDonorProfile={hasDonorProfile}
          passedEligibility={passedEligibility}
        />

        {/* Clearly Labelled Demo Blood Requests Preview */}
        <DemoBloodRequestsSection />

        <div className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#475569]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <p>
            <strong>Medical safety notice:</strong> Preliminary eligibility and
            online pledges help coordinate faster, but final screening,
            haemoglobin testing, and transfusion approval always happen in
            person at the licensed blood centre.
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
