import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { DonorDashboardClient } from "@/components/DonorDashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Donor Dashboard" };

export default async function DonorDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard/donor");
  if (user.role !== "donor") {
    redirect(getDashboardPathForRole(user.role));
  }

  const store = getStore();
  const [profile, responses, allDonations, certificates, allRequests] =
    await Promise.all([
      store.getDonorProfile(user.uid),
      store.listResponsesForDonor(user.uid),
      store.listDonationRecords(),
      store.listCertificatesForDonor(user.uid),
      store.listBloodRequests(),
    ]);

  if (!profile) redirect("/onboarding");

  const reqMap = new Map(allRequests.map((r) => [r.id, r]));
  const invitations = responses.map((resp) => {
    const req = reqMap.get(resp.requestId);
    return {
      ...resp,
      requestSummary: req
        ? {
            id: req.id,
            hospitalName: req.hospitalName,
            locality: req.locality,
            bloodGroup: req.bloodGroup,
            unitsRequested: req.unitsRequested,
            urgency: req.urgency,
            status: req.status,
            neededByDate: req.neededByDate,
            expiresAt: req.expiresAt,
          }
        : null,
    };
  });

  return (
    <WorkspaceShell user={user}>
      <DonorDashboardClient
        initialProfile={profile}
        initialInvitations={invitations}
        initialDonations={allDonations.filter((d) => d.donorUid === user.uid)}
        initialCertificates={certificates}
      />
    </WorkspaceShell>
  );
}
