import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { DonorRegisterForm } from "@/components/DonorRegisterForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Register as a Blood Donor" };

export default async function DonateRegisterPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-12">
          <div className="mx-auto max-w-lg bc-card-elevated bg-white p-8 text-center space-y-4">
            <h1 className="text-[26px] font-extrabold text-[#0F172A]">
              Register as a Blood Donor
            </h1>
            <p className="text-[14px] text-[#64748B]">
              Create a new voluntary donor account or sign in to save your donor
              profile using your existing BloodConnect account.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/register?role=donor" className="bc-btn-primary">
                Create Donor Account
              </Link>
              <Link href="/login?next=/donate/register" className="bc-btn-neutral">
                Sign In to Existing Account
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const store = getStore();
  const [userRecord, existingProfile, screening] = await Promise.all([
    store.getUserByUid(user.uid),
    store.getDonorProfile(user.uid),
    store.listScreeningRecords(user.uid),
  ]);

  const passedEligibility =
    existingProfile?.screeningStatus === "basic_criteria_satisfied" ||
    screening.some((s) => s.outcome === "basic_criteria_satisfied");

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
        <DonorRegisterForm
          defaultName={userRecord?.displayName ?? user.displayName}
          defaultPhone={userRecord?.phone ?? ""}
          defaultEmail={user.email}
          existingProfile={existingProfile}
          passedEligibility={passedEligibility}
        />
      </main>
      <SiteFooter />
    </>
  );
}
