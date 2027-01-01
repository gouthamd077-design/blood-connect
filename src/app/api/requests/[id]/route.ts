import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBloodComponentLabel } from "@/lib/domain/blood";
import { sanitizeResponseForViewer } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";
import { queryPublicStock } from "@/lib/services/stock-service";
import { bloodComponentSchema, bloodGroupSchema } from "@/lib/services/validation";
import { z } from "zod";

const patchSchema = z.object({
  action: z.enum([
    "hospital_approve",
    "hospital_reject",
    "hospital_request_info",
    "hospital_flag_duplicate",
    "provide_info",
    "mark_in_progress",
    "mark_fulfilled",
    "cancel",
    "approve_flagged",
    "reject_flagged",
    "run_matching",
  ]),
  notes: z.string().trim().max(600).optional(),
  // Optional hospital confirmation overrides during `hospital_approve`
  bloodGroup: bloodGroupSchema.optional(),
  bloodComponent: bloodComponentSchema.optional(),
  bloodComponentOther: z.string().trim().max(120).optional(),
  unitsRequested: z.coerce.number().int().min(1).max(20).optional(),
  urgency: z
    .enum(["routine", "scheduled", "urgent", "emergency", "critical"])
    .optional(),
  customStage2Minutes: z.coerce.number().int().min(1).max(180).optional(),
  customStage3Minutes: z.coerce.number().int().min(2).max(360).optional(),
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
    bloodGroup: bloodReq.bloodGroupUnknown ? null : bloodReq.bloodGroup,
    origin: bloodReq.location,
    maxDistanceKm: Math.max(25, bloodReq.currentRadiusKm),
    includeHistoricDirectory: true,
    sortBy: "distance",
    maxCentres: 15,
  });

  const isClosed =
    bloodReq.status === "fulfilled" ||
    bloodReq.status === "cancelled" ||
    bloodReq.status === "rejected" ||
    bloodReq.status === "expired";
  const isAcceptedDonor = Boolean(
    donorResp && (donorResp.status === "accepted" || donorResp.status === "on_the_way")
  );
  const hidePrivateDetails = user.role === "donor" && (!isAcceptedDonor || isClosed);

  return NextResponse.json({
    ok: true,
    request: hidePrivateDetails
      ? {
          ...bloodReq,
          contactPhone: "",
          patientName: undefined,
          supportingDocStoragePath: undefined,
        }
      : bloodReq,
    authorisedRequesterContact:
      !isClosed && (isAcceptedDonor || isOwner || isAdmin || isVerifiedInstitution)
        ? {
            name: bloodReq.requesterName,
            phone: bloodReq.contactPhone,
          }
        : null,
    responses: visibleResponses,
    counts: {
      invited: allResponses.length,
      accepted: allResponses.filter(
        (r) => r.status === "accepted" || r.status === "on_the_way"
      ).length,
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
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid action." },
      { status: 400 }
    );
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

  // ---- HOSPITAL VERIFICATION WORKFLOW ----
  if (action === "hospital_approve") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        {
          error:
            "Only an authorized verified hospital or blood bank can approve requests for donor matching.",
        },
        { status: 403 }
      );
    }
    if (
      bloodReq.status !== "pending_hospital_verification" &&
      bloodReq.status !== "needs_info" &&
      bloodReq.status !== "pending_review"
    ) {
      return NextResponse.json(
        { error: "This request is not awaiting hospital verification." },
        { status: 400 }
      );
    }

    const nextGroup = parsed.data.bloodGroup ?? bloodReq.bloodGroup;
    const nextComp = parsed.data.bloodComponent ?? bloodReq.bloodComponent ?? "whole_blood";
    if (bloodReq.bloodGroupUnknown && !parsed.data.bloodGroup) {
      return NextResponse.json(
        {
          error:
            "Confirm the patient's exact blood group before approving donor matching.",
        },
        { status: 400 }
      );
    }
    if (nextComp === "not_sure" || (nextComp === "other" && !parsed.data.bloodComponentOther?.trim() && !bloodReq.bloodComponentOther?.trim())) {
      return NextResponse.json(
        {
          error:
            "Confirm the exact required blood component before notifying donors.",
        },
        { status: 400 }
      );
    }

    bloodReq.bloodGroup = nextGroup;
    bloodReq.bloodGroupUnknown = false;
    bloodReq.bloodComponent = nextComp;
    if (parsed.data.bloodComponentOther !== undefined) {
      bloodReq.bloodComponentOther = parsed.data.bloodComponentOther.trim() || undefined;
    }
    if (parsed.data.unitsRequested !== undefined) {
      bloodReq.unitsRequested = parsed.data.unitsRequested;
    }
    if (parsed.data.urgency !== undefined) {
      bloodReq.urgency = parsed.data.urgency;
    }
    if (parsed.data.customStage2Minutes !== undefined) {
      bloodReq.customStage2Minutes = parsed.data.customStage2Minutes;
    }
    if (parsed.data.customStage3Minutes !== undefined) {
      bloodReq.customStage3Minutes = parsed.data.customStage3Minutes;
    }
    bloodReq.status = "matching";
    bloodReq.currentRadiusKm = 5;
    bloodReq.escalationStage = 1;
    bloodReq.matchingStartedAt = nowIso;
    bloodReq.hospitalVerifiedByUid = user.uid;
    bloodReq.hospitalVerifiedByName = institution?.legalName ?? user.displayName;
    bloodReq.hospitalVerifiedAt = nowIso;
    bloodReq.hospitalVerificationNotes = notes || "Verified by hospital.";
    bloodReq.infoRequestMessage = undefined;
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);

    const { runMatchingForRequest } = await import(
      "@/lib/services/matching-service"
    );
    const matchResult = await runMatchingForRequest(bloodReq, now);

    await store.saveVerificationRecord({
      id: randomId("ver", 8),
      entityType: "request",
      entityId: bloodReq.id,
      action: "approved",
      reason: notes || "Hospital verified component, group, units & urgency.",
      reviewedByUid: user.uid,
      reviewedByName: institution?.legalName ?? user.displayName,
      createdAt: nowIso,
    });

    await store.appendAdminLog({
      id: randomId("log", 8),
      actorUid: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      action: "request.hospital_approve",
      targetType: "blood_request",
      targetId: bloodReq.id,
      details: `Approved ${bloodReq.bloodGroup} ${getBloodComponentLabel(bloodReq.bloodComponent, bloodReq.bloodComponentOther)} (${bloodReq.unitsRequested} unit(s)).`,
      createdAt: nowIso,
    });

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `hosp_approved:${bloodReq.id}`,
      type: "request_approved",
      title: `Hospital verified request ${bloodReq.id}`,
      body: `Donor matching started within 5 km for ${bloodReq.bloodGroup} ${getBloodComponentLabel(bloodReq.bloodComponent, bloodReq.bloodComponentOther)}.`,
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq, matchResult });
  }

  if (action === "hospital_reject") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        { error: "Only a verified hospital or administrator can reject requests." },
        { status: 403 }
      );
    }
    bloodReq.status = "rejected";
    bloodReq.closedAt = nowIso;
    bloodReq.closedByUid = user.uid;
    bloodReq.hospitalVerificationNotes = notes || "Rejected during hospital verification.";
    bloodReq.closureNotes = bloodReq.hospitalVerificationNotes;
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);
    await store.stopNotificationsForRequest(bloodReq.id);

    await store.saveVerificationRecord({
      id: randomId("ver", 8),
      entityType: "request",
      entityId: bloodReq.id,
      action: "rejected",
      reason: bloodReq.closureNotes,
      reviewedByUid: user.uid,
      reviewedByName: institution?.legalName ?? user.displayName,
      createdAt: nowIso,
    });

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `hosp_rejected:${bloodReq.id}`,
      type: "request_status",
      title: `Request ${bloodReq.id} rejected by hospital`,
      body: bloodReq.closureNotes,
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "hospital_request_info") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        { error: "Only a verified hospital or administrator can request more info." },
        { status: 403 }
      );
    }
    bloodReq.status = "needs_info";
    bloodReq.infoRequestMessage =
      notes || "Please provide the hospital reference ID or supporting medical document.";
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);

    await store.saveVerificationRecord({
      id: randomId("ver", 8),
      entityType: "request",
      entityId: bloodReq.id,
      action: "needs_info",
      reason: bloodReq.infoRequestMessage,
      reviewedByUid: user.uid,
      reviewedByName: institution?.legalName ?? user.displayName,
      createdAt: nowIso,
    });

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `hosp_info:${bloodReq.id}:${Date.now()}`,
      type: "request_status",
      title: `More information needed for ${bloodReq.id}`,
      body: bloodReq.infoRequestMessage,
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "hospital_flag_duplicate") {
    if (!isVerifiedInst && !isAdmin) {
      return NextResponse.json(
        { error: "Only a verified hospital or administrator can flag duplicates." },
        { status: 403 }
      );
    }
    bloodReq.status = "pending_review";
    bloodReq.flaggedReason = notes || "Flagged as possible duplicate by hospital.";
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);
    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "provide_info") {
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: "Only the requester can submit requested information." },
        { status: 403 }
      );
    }
    if (bloodReq.status !== "needs_info") {
      return NextResponse.json(
        { error: "This request is not waiting for additional information." },
        { status: 400 }
      );
    }
    bloodReq.notes = [bloodReq.notes, notes ? `Requester update: ${notes}` : null]
      .filter(Boolean)
      .join("\n");
    bloodReq.status = "pending_hospital_verification";
    bloodReq.updatedAt = nowIso;
    await store.saveBloodRequest(bloodReq);
    return NextResponse.json({ ok: true, request: bloodReq });
  }

  // ---- EXISTING ADMIN DUPLICATE REVIEW ----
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
      bloodReq.closureNotes =
        notes || "Rejected as duplicate during admin review.";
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
        {
          error:
            "Only the requester or an administrator can cancel this request.",
        },
        { status: 403 }
      );
    }
    if (
      bloodReq.status === "fulfilled" ||
      bloodReq.status === "cancelled" ||
      bloodReq.status === "rejected" ||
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
        {
          error:
            "Only a verified hospital or blood bank can move a request to In Progress.",
        },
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
            "A verified hospital or blood bank must confirm donation completion before marking a request fulfilled.",
        },
        { status: 403 }
      );
    }
    bloodReq.status = "fulfilled";
    bloodReq.closedAt = nowIso;
    bloodReq.closedByUid = user.uid;
    bloodReq.closureNotes =
      notes ||
      "Donation completion and suitability confirmed by verified healthcare facility.";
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
      title: `Request ${bloodReq.id} completed`,
      body: "Hospital confirmed donation completion. Shared donor contact details are now closed.",
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, request: bloodReq });
  }

  if (action === "run_matching") {
    if (!isAdmin && !isVerifiedInst) {
      return NextResponse.json(
        {
          error:
            "Only a verified hospital or administrator can trigger donor matching.",
        },
        { status: 403 }
      );
    }
    const { runMatchingForRequest } = await import(
      "@/lib/services/matching-service"
    );
    const matchResult = await runMatchingForRequest(bloodReq, now);
    return NextResponse.json({ ok: true, matchResult });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
