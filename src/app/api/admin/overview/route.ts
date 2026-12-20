import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 }
    );
  }

  const store = getStore();
  const [
    users,
    institutions,
    requests,
    donations,
    reports,
    verificationHistory,
    logs,
  ] = await Promise.all([
    store.listUsers(),
    store.listInstitutions(),
    store.listBloodRequests(),
    store.listDonationRecords(),
    store.listReports(),
    store.listVerificationRecords(),
    store.listAdminLogs(150),
  ]);

  const metrics = {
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
    completedRequests: requests.filter((r) => r.status === "fulfilled").length,
    flaggedRequests: requests.filter((r) => r.status === "pending_review").length,
    pendingDonations: donations.filter((d) => d.status === "pending").length,
    openReports: reports.filter((r) => r.status === "open").length,
  };

  // Strip password hashes from admin user list
  const safeUsers = users.map((u) => {
    const copy = { ...u };
    delete copy.passwordHash;
    return copy;
  });

  return NextResponse.json({
    ok: true,
    metrics,
    institutions,
    requests,
    donations,
    reports,
    verificationHistory,
    users: safeUsers,
    logs,
  });
}
