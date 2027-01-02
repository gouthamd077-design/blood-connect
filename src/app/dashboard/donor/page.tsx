import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBloodComponentLabel, haversineKm } from "@/lib/domain/blood";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { DonorDashboardClient } from "@/components/DonorDashboardClient";
import { LiveBloodRequestsClient } from "@/components/LiveBloodRequestsClient";
import { DemoBloodRequestsSection } from "@/components/DemoBloodRequestsSection";

export const dynamic = "force-dynamic";
export const metadata = { title: "Donor Dashboard" };

export default async function DonorDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard/donor");

  const store = getStore();
  const [profile, responses, allDonations, certificates, allRequests] =
    await Promise.all([
      store.getDonorProfile(user.uid),
      store.listResponsesForDonor(user.uid),
      store.listDonationRecords(),
      store.listCertificatesForDonor(user.uid),
      store.listBloodRequests(),
    ]);

  // Never redirect prospective donors to Request Blood — send them to eligibility check first!
  if (!profile) redirect("/eligibility");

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

  const nearbyRequests = allRequests
    .filter((r) => r.status === "matching" || r.status === "in_progress")
    .map((r) => ({
      id: r.id,
      hospitalName: r.hospitalName,
      locality: r.locality,
      bloodGroup: r.bloodGroup,
      bloodGroupUnknown: Boolean(r.bloodGroupUnknown),
      bloodComponentLabel: getBloodComponentLabel(
        r.bloodComponent,
        r.bloodComponentOther
      ),
      unitsRequested: r.unitsRequested,
      urgency: r.urgency,
      neededByDate: r.neededByDate,
      distanceKm: Number(haversineKm(profile.location, r.location).toFixed(1)),
      alreadyInvited: responses.some((resp) => resp.requestId === r.id),
    }))
    .filter((r) => r.distanceKm <= 100)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <WorkspaceShell user={user}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link
            href="/notifications"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-bold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Bell className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
            Notifications
          </Link>
        </div>

        <DonorDashboardClient
          initialProfile={profile}
          initialInvitations={invitations}
          initialNearbyRequests={nearbyRequests}
          initialDonations={allDonations.filter((d) => d.donorUid === user.uid)}
          initialCertificates={certificates}
        />

        <LiveBloodRequestsClient
          isSignedIn={true}
          hasDonorProfile={true}
          passedEligibility={profile.screeningStatus === "basic_criteria_satisfied"}
        />

        <DemoBloodRequestsSection />
      </div>
    </WorkspaceShell>
  );
}
