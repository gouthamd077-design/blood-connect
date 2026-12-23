import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { path } = await context.params;
  const blobPath = path.join("/");
  if (!blobPath.startsWith("evidence/") || blobPath.includes("..")) {
    return NextResponse.json({ error: "Invalid evidence path." }, { status: 400 });
  }

  const store = getStore();
  const blob = await store.getEvidenceBlob(blobPath);
  if (!blob) {
    return NextResponse.json({ error: "Evidence file not found." }, { status: 404 });
  }

  // Restrict access to owner, admin, or verified clinical institution reviewing donation evidence
  const isOwner = blob.ownerUid === user.uid;
  const isAdmin = user.role === "admin";
  let isVerifiedClinicalStaff = false;
  if (
    blob.entityType === "donation" &&
    (user.role === "hospital" || user.role === "blood_bank")
  ) {
    const inst = await store.getInstitutionByOwner(user.uid);
    isVerifiedClinicalStaff = Boolean(
      inst &&
        inst.verificationStatus === "verified" &&
        (blobPath.startsWith("evidence/requests/") ||
          inst.clinicalPermissionsGranted)
    );
  }

  if (!isOwner && !isAdmin && !isVerifiedClinicalStaff) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const buffer = Buffer.from(blob.base64, "base64");
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": blob.mimeType,
      "Content-Disposition": `attachment; filename="${blob.fileName}"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
