import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { sanitizeResponseForViewer } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";
import { queryPublicStock } from "@/lib/services/stock-service";
import { z } from "zod";

const patchSchema = z.object({
  action: z.enum([
    "mark_in_progress",
    "mark_fulfilled",
    "cancel",
    "approve_flagged",
    "reject_flagged",
    "run_matching",
  ]),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  const isOwner = bloodReq.requesterUid === user.uid;
  const isAdmin = user.role === "admin";
  let isVerifiedInstitution = false;
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    isVerifiedInstitution = Boolean(inst && inst.verificationStatus === "verified");
  }

  const donorResp =
    user.role === "donor"
      ? await store.getDonorResponse(bloodReq.id, user.uid)
      : null;

  if (!isOwner && !isAdmin && !isVerifiedInstitution && !donorResp) {
    return NextResponse.json(
      { error: "You do not have permission to view this request." },
      { status: 403 }
    );
  }

  const allResponses = await store.listResponsesForRequest(bloodReq.id);
  // Donors only see their own response record; requesters/staff/admin see sanitized list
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

  // Never leak requester phone to donors who have not accepted or after closure
  const isClosed =
    bloodReq.status === "fulfilled" ||
    bloodReq.status === "cancelled" ||
    bloodReq.status === "expired";
  const hideRequesterPhone =
    user.role === "donor" &&
    (!donorResp || donorResp.status !== "accepted" || isClosed);

  return NextResponse.json({
    ok: true,
    request: hideRequesterPhone
      ? { ...bloodReq, contactPhone: "" }
      : bloodReq,
    responses: visibleResponses,
    counts: {
      invited: allResponses.length,
      accepted: allResponses.filter((r) => r.status === "accepted").length,
      declined: allResponses.filter((r) => r.status === "declined").length,
    },
    nearbyStock,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const { action, notes } = parsed.data;
  const isOwner = bloodReq.requesterUid === user.uid;
  const isAdmin = user.role === "admin";
  let institution = null;
  if (user.role === "hospital" || user.role === "blood_bank") {
    institution = await store.getInstitutionByOwner(user.uid);
  }
  const isVerifiedInst = Boolean(
    institution && institution.verificationStatus === "verified"
  );
  const now = new Date();
  const nowIso = now.toISOString();

  if (action === "approve_flagged" || action === "reject_flagged") {
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only administrators can review flagged requests." },
        { status: 403 }
      );
    }
    if (bloodReq.status !== "pending_review") {
      return NextResponse.json(
        { error: "This request is not awaiting review." },
        { status: 400 }
      );
    }

    bloodReq.flagReviewedBy = user.uid;
    bloodReq.flagReviewedAt = nowIso;
    bloodReq.flagDecisionNotes = notes;
    bloodReq.updatedAt = nowIso;

    if (action === "approve_flagged") {
      bloodReq.status = "matching";
      bloodReq.matchingStartedAt = nowIso;
      await store.saveBloodRequest(bloodReq);
      const { runMatchingForRequest } = await import(
        "@/lib/services/matching-service"
      );
      await runMatchingForRequest(bloodReq, now);
    } else {
      bloodReq.status = "cancelled";
      bloodReq.closedAt = nowIso;
      bloodReq.closedByUid = user.uid;
      bloodReq.closureNotes = notes || "Rejected as duplicate during admin review.";
      await store.saveBloodRequest(bloodReq);
      await store.stopNotificationsForRequest(bloodReq.id);
    }

    await store.saveVerificationRecord({
      id: randomId("ver", 8),
      entityType: "request",
      entityId: bloodReq.id,
      action: action === "approve_flagged" ? "approved" : "rejected",
      reason: notes || `Admin ${action}`,
      reviewedByUid: user.uid,
      reviewedByName: user.displayName,
      createdAt: nowIso,
    });

    await store.appendAdminLog({
      id: randomId("log", 8),
      actorUid: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      action: `request.${action}`,
      targetType: "blood_request",
      targetId: bloodReq.id,
      details: notes || `Request ${bloodReq.id} ${action}.`,
      createdAt: nowIso,
    });

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `flag_decision:${bloodReq.id}:${action}`,
      type: "request_approved",
      title:
        action === "approve_flagged"
          ? `Request ${bloodReq.id} approved for matching`
          : `Request ${bloodReq.id} closed as duplicate`,
      body:
        notes ||
        (action === "approve_flagged"
          ? "Donor matching has now started within 5 km."
          : "Please continue tracking the existing active request."),
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "cancel") {
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: "Only the requester or an administrator can cancel this request." },
        { status: 403 }
      );
    }
    if (
      bloodReq.status === "fulfilled" ||
      bloodReq.status === "cancelled" ||
      bloodReq.status === "expired"
    ) {
      return NextResponse.json(
        { error: "This request is already closed." },
        { status: 400 }
      );
    }
    bloodReq.status = "cancelled";
    bloodReq.closedAt = nowIso;
    bloodReq.closedByUid = user.uid;
    bloodReq.closureNotes = notes || "Cancelled by requester.";
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);
    await store.stopNotificationsForRequest(bloodReq.id);

    const responses = await store.listResponsesForRequest(bloodReq.id);
    for (const r of responses) {
      if (r.status === "invited") {
        r.status = "expired";
        await store.saveDonorResponse(r);
      }
    }

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "mark_in_progress") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        { error: "Only a verified hospital or blood bank can move a request to In Progress." },
        { status: 403 }
      );
    }
    bloodReq.status = "in_progress";
    bloodReq.updatedAt = nowIso;
    if (institution) bloodReq.fulfilledByInstitutionId = institution.id;
    await store.saveBloodRequest(bloodReq);
    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "mark_fulfilled") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        {
          error:
            "A verified hospital or blood bank must confirm suitability and supply before marking a request fulfilled.",
        },
        { status: 403 }
      );
    }
    bloodReq.status = "fulfilled";
    bloodReq.closedAt = nowIso;
    bloodReq.closedByUid = user.uid;
    bloodReq.closureNotes =
      notes || "Suitability and supply confirmed by verified healthcare facility.";
    if (institution) bloodReq.fulfilledByInstitutionId = institution.id;
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);
    await store.stopNotificationsForRequest(bloodReq.id);

    await store.appendAdminLog({
      id: randomId("log", 8),
      actorUid: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      action: "request.fulfilled",
      targetType: "blood_request",
      targetId: bloodReq.id,
      details: bloodReq.closureNotes,
      createdAt: nowIso,
    });

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `fulfilled:${bloodReq.id}`,
      type: "request_status",
      title: `Request ${bloodReq.id} fulfilled`,
      body: "Hospital confirmed suitability and supply. Shared donor contact details are now closed.",
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "run_matching") {
    if (!isAdmin && !isOwner) {
      return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }
    const { runMatchingForRequest } = await import(
      "@/lib/services/matching-service"
    );
    const matchResult = await runMatchingForRequest(bloodReq, now);
    return NextResponse.json({ ok: true, matchResult });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
