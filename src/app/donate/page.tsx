import Link from "next/link";
import { Calendar, Heart, MapPin, ShieldCheck, UserPlus } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Donate Blood — BloodConnect",
};

export default async function DonateBloodPage() {
  const user = await getSessionUser();
  const hasDonorProfile = user
    ? Boolean(await getStore().getDonorProfile(user.uid))
    : false;

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-10 md:py-14">
        <div className="mx-auto max-w-4xl space-y-8">
          <div className="rounded-3xl border border-[#FECACA] bg-[linear-gradient(135deg,#FFFFFF_0%,#FEF2F2_100%)] p-8 text-center space-y-3 shadow-sm">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626] mx-auto">
              <Heart className="h-7 w-7" aria-hidden="true" />
            </span>
            <h1 className="text-[30px] font-extrabold tracking-[-0.025em] text-[#0F172A] md:text-[38px]">
              Your donation could help someone in need.
            </h1>
            <p className="mx-auto max-w-2xl text-[15px] text-[#475569]">
              Keep it simple. Check basic eligibility, register as a voluntary
              donor, respond to nearby hospital-verified requests, or join a
              local blood donation camp.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Link
              href={hasDonorProfile ? "/dashboard/donor" : "/eligibility"}
              className="group flex flex-col justify-between rounded-2xl border-2 border-[#DC2626] bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DC2626] text-white">
                <UserPlus className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <h2 className="text-[19px] font-extrabold text-[#0F172A]">
                  {hasDonorProfile ? "Open Donor Dashboard" : "Register as a Donor"}
                </h2>
                <p className="mt-1.5 text-[14px] text-[#64748B]">
                  {hasDonorProfile
                    ? "Manage availability, view nearby verified requests, and edit your donor details."
                    : "Complete the voice-assisted eligibility questionnaire first, then register your donor profile."}
                </p>
              </div>
              <span className="mt-4 text-[13px] font-bold text-[#DC2626]">
                {hasDonorProfile ? "Go to Donor Dashboard →" : "Start Eligibility Check →"}
              </span>
            </Link>

            <Link
              href={hasDonorProfile ? "/dashboard/donor" : "/#verified-emerg-heading"}
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#16A34A] hover:shadow-md"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0FDF4] text-[#16A34A]">
                <MapPin className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <h2 className="text-[19px] font-extrabold text-[#0F172A]">
                  View Nearby Requests
                </h2>
                <p className="mt-1.5 text-[14px] text-[#64748B]">
                  Browse hospital-verified emergency requests that need
                  compatible voluntary donors.
                </p>
              </div>
              <span className="mt-4 text-[13px] font-bold text-[#15803D]">
                See Verified Requests →
              </span>
            </Link>

            <Link
              href="/camps"
              className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#EA580C] hover:shadow-md"
            >
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF7ED] text-[#EA580C]">
                <Calendar className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="mt-4">
                <h2 className="text-[19px] font-extrabold text-[#0F172A]">
                  Find Donation Camps
                </h2>
                <p className="mt-1.5 text-[14px] text-[#64748B]">
                  Browse upcoming college, hospital, NGO, and community blood
                  donation camps near you.
                </p>
              </div>
              <span className="mt-4 text-[13px] font-bold text-[#C2410C]">
                Browse Camps →
              </span>
            </Link>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#475569]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <p>
              <strong>Your safety comes first:</strong> BloodConnect only checks
              preliminary criteria and weekly availability. Final screening,
              haemoglobin testing, and donation approval always happen in person
              at the licensed blood centre.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
