import { redirect } from "next/navigation";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Administrator Console" };

export default async function AdminDashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/dashboard/admin");
  if (user.role !== "admin") {
    redirect(getDashboardPathForRole(user.role));
  }

  const store = getStore();
  const [users, institutions, requests, donations, reports, logs] =
    await Promise.all([
      store.listUsers(),
      store.listInstitutions(),
      store.listBloodRequests(),
      store.listDonationRecords(),
      store.listReports(),
      store.listAdminLogs(150),
    ]);

  return (
    <WorkspaceShell user={user}>
      <AdminDashboardClient
        initialData={{
          metrics: {
            totalUsers: users.length,
            verifiedInstitutions: institutions.filter(
              (i) => i.verificationStatus === "verified"
            ).length,
            pendingInstitutions: institutions.filter(
              (i) => i.verificationStatus === "pending_verification"
            ).length,
            activeRequests: requests.filter(
              (r) =>
                r.status === "matching" ||
                r.status === "in_progress" ||
                r.status === "pending_review"
            ).length,
            completedRequests: requests.filter((r) => r.status === "fulfilled")
              .length,
            flaggedRequests: requests.filter(
              (r) => r.status === "pending_review"
            ).length,
            pendingDonations: donations.filter((d) => d.status === "pending")
              .length,
            openReports: reports.filter((r) => r.status === "open").length,
          },
          institutions,
          requests,
          donations,
          reports,
          logs,
        }}
      />
    </WorkspaceShell>
  );
}
