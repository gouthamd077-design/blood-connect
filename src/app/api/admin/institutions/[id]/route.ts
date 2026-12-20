import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const actionSchema = z.object({
  action: z.enum([
    "verify",
    "reject",
    "suspend",
    "reinstate",
    "grant_clinical",
    "revoke_clinical",
  ]),
  reason: z.string().trim().min(2).max(500),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const store = getStore();
  const inst = await store.getInstitution(id);
  if (!inst) {
    return NextResponse.json({ error: "Institution not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Provide a valid action and reason." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const { action, reason } = parsed.data;
  let verAction: "approved" | "rejected" | "suspended" | "reinstated" = "approved";

  if (action === "verify") {
    inst.verificationStatus = "verified";
    inst.verifiedBy = user.uid;
    inst.verifiedAt = nowIso;
    verAction = "approved";
  } else if (action === "reject") {
    inst.verificationStatus = "rejected";
    inst.clinicalPermissionsGranted = false;
    verAction = "rejected";
  } else if (action === "suspend") {
    inst.verificationStatus = "suspended";
    inst.clinicalPermissionsGranted = false;
    await store.revokeUserSessions(inst.ownerUid);
    verAction = "suspended";
  } else if (action === "reinstate") {
    inst.verificationStatus = "verified";
    verAction = "reinstated";
  } else if (action === "grant_clinical") {
    if (inst.verificationStatus !== "verified") {
      return NextResponse.json(
        { error: "Verify the institution before granting clinical permissions." },
        { status: 400 }
      );
    }
    inst.clinicalPermissionsGranted = true;
    verAction = "approved";
  } else if (action === "revoke_clinical") {
    inst.clinicalPermissionsGranted = false;
    verAction = "suspended";
  }

  inst.verificationNotes = reason;
  inst.updatedAt = nowIso;
  await store.saveInstitution(inst);

  await store.saveVerificationRecord({
    id: randomId("ver", 8),
    entityType: "institution",
    entityId: inst.id,
    action: verAction,
    reason,
    evidencePath: inst.evidenceStoragePath,
    reviewedByUid: user.uid,
    reviewedByName: user.displayName,
    createdAt: nowIso,
  });

  await store.appendAdminLog({
    id: randomId("log", 8),
    actorUid: user.uid,
    actorName: user.displayName,
    actorRole: user.role,
    action: `institution.${action}`,
    targetType: "institution",
    targetId: inst.id,
    details: `${inst.legalName}: ${reason}`,
    createdAt: nowIso,
  });

  await store.createNotificationIfAbsent({
    id: randomId("notif", 8),
    userUid: inst.ownerUid,
    eventKey: `inst_action:${inst.id}:${action}:${nowIso}`,
    type: "institution_update",
    title: `Institution status update: ${inst.legalName}`,
    body: reason,
    link: "/dashboard/institution",
    read: false,
    createdAt: nowIso,
  });

  return NextResponse.json({ ok: true, institution: inst });
}
