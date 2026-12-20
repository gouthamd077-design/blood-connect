import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { sanitizeResponseForViewer } from "@/lib/domain/matching";
import { queryPublicStock } from "@/lib/services/stock-service";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { RequestDetailClient } from "@/components/RequestDetailClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Track Request" };

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  const { id } = await params;
  if (!user) redirect(`/login?next=${encodeURIComponent(`/requests/${id}`)}`);

  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) notFound();

  const isOwner = bloodReq.requesterUid === user.uid;
  const isAdmin = user.role === "admin";
  let isVerifiedInstitution = false;
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    isVerifiedInstitution = Boolean(
      inst && inst.verificationStatus === "verified"
    );
  }
  const donorResp =
    user.role === "donor"
      ? await store.getDonorResponse(bloodReq.id, user.uid)
      : null;

  if (!isOwner && !isAdmin && !isVerifiedInstitution && !donorResp) {
    redirect("/dashboard");
  }

  const allResponses = await store.listResponsesForRequest(bloodReq.id);
  const visibleResponses =
    user.role === "donor" && !isOwner && !isAdmin
      ? donorResp
        ? [donorResp]
        : []
      : allResponses.map((r) =>
          sanitizeResponseForViewer(
            r,
            bloodReq.status,
            user.role,
            user.uid,
            isOwner
          )
        );

  const nearbyStock = await queryPublicStock({
    bloodGroup: bloodReq.bloodGroup,
    origin: bloodReq.location,
    maxDistanceKm: Math.max(25, bloodReq.currentRadiusKm),
  });

  const isClosed =
    bloodReq.status === "fulfilled" ||
    bloodReq.status === "cancelled" ||
    bloodReq.status === "expired";
  const safeRequest =
    user.role === "donor" &&
    (!donorResp || donorResp.status !== "accepted" || isClosed)
      ? { ...bloodReq, contactPhone: "" }
      : bloodReq;

  return (
    <WorkspaceShell user={user}>
      <RequestDetailClient
        initialRequest={safeRequest}
        initialResponses={visibleResponses}
        initialCounts={{
          invited: allResponses.length,
          accepted: allResponses.filter((r) => r.status === "accepted").length,
          declined: allResponses.filter((r) => r.status === "declined").length,
        }}
        nearbyStock={nearbyStock}
        viewerRole={user.role}
        isOwner={isOwner}
        isVerifiedInstitution={isVerifiedInstitution}
      />
    </WorkspaceShell>
  );
}
