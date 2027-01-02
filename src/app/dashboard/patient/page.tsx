import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { PatientDashboardClient } from "@/components/PatientDashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request Blood Dashboard" };

export default async function PatientDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard/patient");
  // Both donor & patient personal accounts can request blood without switching accounts!
  if (user.role === "hospital" || user.role === "blood_bank") {
    redirect("/dashboard/institution");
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
    <WorkspaceShell user={user}>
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
    </WorkspaceShell>
  );
}
