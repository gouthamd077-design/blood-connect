import Link from "next/link";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { PatientDashboardClient } from "@/components/PatientDashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request Blood" };

export default async function RequestBloodPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main-content" className="bc-container flex-1 py-12">
          <div className="mx-auto max-w-2xl bc-card-elevated bg-white p-8 text-center space-y-4">
            <span className="inline-flex rounded-full bg-[#FEF2F2] px-3 py-1 text-[12px] font-bold uppercase text-[#DC2626]">
              Hospital-Verified Request
            </span>
            <h1 className="text-[28px] font-extrabold text-[#0F172A] md:text-[34px]">
              Raise a Blood Request
            </h1>
            <p className="text-[15px] text-[#64748B]">
              Sign in to submit a tracked blood request with blood component,
              hospital verification, and automatic 5 → 10 → 25 km radius
              matching. Public blood bank search stays open without signing in.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login?role=patient&next=/request-blood"
                className="bc-btn-primary"
              >
                Sign In to Request Blood
              </Link>
              <Link
                href="/demo?step=1"
                className="bc-btn-primary !bg-[#EA580C] !border-[#EA580C] hover:!bg-[#C2410C]"
              >
                Try Interactive Mandya Demo
              </Link>
              <Link href="/find-blood" className="bc-btn-secondary">
                Search Blood Banks Now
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
          accepted: responses.filter((x) => x.status === "accepted").length,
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
      <main id="main-content" className="bc-container flex-1 py-8 md:py-12">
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
      </main>
      <SiteFooter />
    </>
  );
}
