import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { BLOOD_GROUPS } from "@/lib/domain/blood";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { InstitutionDashboardClient } from "@/components/InstitutionDashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Institution Workspace" };

export default async function InstitutionDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard/institution");
  if (user.role !== "hospital" && user.role !== "blood_bank") {
    redirect(getDashboardPathForRole(user.role));
  }

  const store = getStore();
  const inst = await store.getInstitutionByOwner(user.uid);
  if (!inst) redirect("/onboarding");

  const [rawStock, allRequests, allDonations] = await Promise.all([
    store.listStockByInstitution(inst.id),
    store.listBloodRequests(),
    store.listDonationRecords(),
  ]);

  const stockByGroup = new Map(rawStock.map((s) => [s.bloodGroup, s]));
  const stock = BLOOD_GROUPS.map(
    (bg) =>
      stockByGroup.get(bg) ?? {
        id: `${inst.id}_${bg.replace("+", "_pos").replace("-", "_neg")}`,
        institutionId: inst.id,
        bloodGroup: bg,
        availableUnits: null,
        reservedUnits: 0,
        issuedUnits: 0,
        version: 0,
        updatedByUid: inst.ownerUid,
        updatedByName: inst.representativeName,
        lastUpdatedAt: null,
      }
  );

  const incomingRequests = allRequests.filter(
    (r) =>
      r.status === "pending_hospital_verification" ||
      r.status === "needs_info" ||
      r.status === "matching" ||
      r.status === "in_progress" ||
      r.hospitalInstitutionId === inst.id
  );

  const instDonations = allDonations.filter(
    (d) =>
      d.institutionId === inst.id ||
      d.facilityName.toLowerCase().includes(inst.legalName.toLowerCase()) ||
      d.status === "pending"
  );

  return (
    <WorkspaceShell user={user}>
      <InstitutionDashboardClient
        institution={inst}
        initialStock={stock}
        initialRequests={incomingRequests}
        initialDonations={instDonations}
      />
    </WorkspaceShell>
  );
}
