import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { PatientDashboardClient } from "@/components/PatientDashboardClient";
import { MandyaDemoClient } from "@/components/MandyaDemoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request Blood" };

export default async function RequestBloodPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-8 md:py-10 space-y-6">
          {/* Individual Donor Search & Interactive Map FIRST — works immediately in Demo Mode! */}
          <MandyaDemoClient initialStep={6} />

          {/* Production sign-in card preserved below */}
          <div className="bc-card bg-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#DC2626]">
                Production Requests (Supabase)
              </span>
              <h2 className="mt-1 text-[20px] font-extrabold text-[#0F172A]">
                Need to submit a real hospital-verified blood request?
              </h2>
              <p className="mt-0.5 text-[14px] text-[#64748B]">
                Sign in to create a tracked request sent directly to verified
                hospital staff. Production donor privacy and verification rules
                stay fully enforced.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/login?role=patient&next=/request-blood"
                className="bc-btn-primary !min-h-[42px] !text-[13px]"
              >
                Sign In to Submit Real Request
              </Link>
              <Link
                href="/find-blood"
                className="bc-btn-neutral !min-h-[42px] !text-[13px]"
              >
                Search Blood Banks
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const store = getStore();
  const [institutions, allRequests] = await Promise.all([
    store.listInstitutions(),
    store.listBloodRequests(),
  ]);

  const myRequests =
    user.role === "admin"
      ? allRequests
      : allRequests.filter((r) => r.requesterUid === user.uid);

  const enriched = await Promise.all(
    myRequests.map(async (r) => {
      const responses = await store.listResponsesForRequest(r.id);
      return {
        ...r,
        counts: {
          invited: responses.length,
          accepted: responses.filter(
            (x) => x.status === "accepted" || x.status === "on_the_way"
          ).length,
          declined: responses.filter((x) => x.status === "declined").length,
        },
      };
    })
  );

  const verifiedHospitals = institutions.filter(
    (i) => i.verificationStatus === "verified"
  );

  return (
    <>
      <SiteHeader user={user} />
      <main id="main-content" className="bc-container flex-1 py-8 md:py-10 space-y-10">
        {/* Instant Individual Donor Search & Interactive Map FIRST (All 8 Blood Groups, Demo Mode) */}
        <MandyaDemoClient initialStep={6} />

        {/* Real Production Request Form & Active Tracked Requests (Supabase) */}
        <div className="border-t border-[#E2E8F0] pt-8">
          <PatientDashboardClient
            defaultName={user.displayName}
            initialRequests={enriched}
            hospitals={verifiedHospitals.map((h) => ({
              id: h.id,
              name: h.legalName,
              locality: h.locality,
              city: h.city,
              lat: h.location.lat,
              lng: h.location.lng,
            }))}
          />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
