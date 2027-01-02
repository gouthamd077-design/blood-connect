import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { generateRequestId, getStore } from "@/lib/db";
import { getBloodComponentLabel } from "@/lib/domain/blood";
import { findSuspectedDuplicate } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { runMatchingForRequest } from "@/lib/services/matching-service";
import { createRequestSchema } from "@/lib/services/validation";
import type { BloodGroup, BloodRequest } from "@/lib/types";

const ALLOWED_DOC_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/plain",
]);
const MAX_DOC_BYTES = 5 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const store = getStore();
  const all = await store.listBloodRequests();

  let scoped: BloodRequest[] = [];
  if (user.role === "admin") {
    scoped = all;
  } else if (user.role === "patient") {
    scoped = all.filter((r) => r.requesterUid === user.uid);
  } else if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    if (!inst || inst.verificationStatus !== "verified") {
      return NextResponse.json({
        ok: true,
        requests: [],
        verificationPending: true,
      });
    }
    scoped = all.filter(
      (r) =>
        r.status === "pending_hospital_verification" ||
        r.status === "needs_info" ||
        r.status === "matching" ||
        r.status === "in_progress" ||
        r.hospitalInstitutionId === inst.id ||
        r.fulfilledByInstitutionId === inst.id
    );
  } else if (user.role === "donor") {
    const donorResponses = await store.listResponsesForDonor(user.uid);
    const reqIds = new Set(donorResponses.map((d) => d.requestId));
    scoped = all.filter((r) => r.requesterUid === user.uid || reqIds.has(r.id));
  }

  const enriched = await Promise.all(
    scoped.map(async (req) => {
      const responses = await store.listResponsesForRequest(req.id);
      const isPrivileged =
        user.role === "admin" ||
        req.requesterUid === user.uid ||
        user.role === "hospital" ||
        user.role === "blood_bank";
      return {
        ...req,
        contactPhone: isPrivileged ? req.contactPhone : undefined,
        patientName: isPrivileged ? req.patientName : undefined,
        supportingDocStoragePath: isPrivileged
          ? req.supportingDocStoragePath
          : undefined,
        counts: {
          invited: responses.length,
          accepted: responses.filter(
            (r) => r.status === "accepted" || r.status === "on_the_way"
          ).length,
          declined: responses.filter((r) => r.status === "declined").length,
        },
      };
    })
  );

  return NextResponse.json({ ok: true, requests: enriched });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (
    user.role !== "patient" &&
    user.role !== "donor" &&
    user.role !== "hospital" &&
    user.role !== "blood_bank" &&
    user.role !== "admin"
  ) {
    return NextResponse.json(
      {
        error:
          "Only patients, caregivers, or verified institutions can create blood requests.",
      },
      { status: 403 }
    );
  }

  const ip = getClientIp(request);
  const limit = checkRateLimit(`req_create:${user.uid}:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests submitted. Please wait a moment." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Check all required request fields.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!data.bloodGroupUnknown && !data.bloodGroup) {
    return NextResponse.json(
      {
        error:
          "Select the required blood group, or choose Unknown / Hospital to Confirm.",
      },
      { status: 400 }
    );
  }
  if (data.bloodComponent === "other" && !data.bloodComponentOther?.trim()) {
    return NextResponse.json(
      { error: "Specify the required blood component when choosing Other." },
      { status: 400 }
    );
  }

  const store = getStore();
  let isVerifiedHospitalCreator = user.role === "admin";
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    if (!inst || inst.verificationStatus !== "verified") {
      return NextResponse.json(
        { error: "Your institution must be verified before creating requests." },
        { status: 403 }
      );
    }
    isVerifiedHospitalCreator = true;
  }

  // Idempotency key prevents accidental double-submission
  if (data.idempotencyKey) {
    const existingByKey = await store.getBloodRequestByIdempotencyKey(
      user.uid,
      data.idempotencyKey
    );
    if (existingByKey) {
      return NextResponse.json({
        ok: true,
        idempotentReplay: true,
        request: existingByKey,
      });
    }
  }

  const resolvedBloodGroup: BloodGroup = data.bloodGroup ?? "O+";
  const isUnknownGroup = Boolean(data.bloodGroupUnknown || !data.bloodGroup);
  const isUnconfirmedComponent =
    data.bloodComponent === "other" || data.bloodComponent === "not_sure";

  const allRequests = await store.listBloodRequests();
  const dup = findSuspectedDuplicate(
    {
      requesterUid: user.uid,
      hospitalName: data.hospitalName,
      bloodGroup: resolvedBloodGroup,
      unitsRequested: data.unitsRequested,
      neededByDate: data.neededByDate,
      location: { lat: data.lat, lng: data.lng },
    },
    allRequests
  );

  if (dup && !data.requestDuplicateReview) {
    return NextResponse.json(
      {
        error: "A similar active request already exists.",
        duplicateDetected: true,
        existingRequest: {
          id: dup.duplicate.id,
          bloodGroup: dup.duplicate.bloodGroup,
          hospitalName: dup.duplicate.hospitalName,
          unitsRequested: dup.duplicate.unitsRequested,
          neededByDate: dup.duplicate.neededByDate,
          status: dup.duplicate.status,
        },
        reason: dup.reason,
      },
      { status: 409 }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const timePart = data.neededByTime?.match(/^\d{2}:\d{2}$/)
    ? `${data.neededByTime}:00+05:30`
    : "23:59:59+05:30";
  const neededEnd = new Date(`${data.neededByDate}T${timePart}`);
  const defaultExpiry = new Date(now.getTime() + 24 * 3600 * 1000);
  const expiresAt =
    !Number.isNaN(neededEnd.getTime()) && neededEnd.getTime() > now.getTime()
      ? neededEnd.toISOString()
      : defaultExpiry.toISOString();

  const requestId = await generateRequestId();

  // Save optional supporting medical document privately (never publicly readable)
  let docStoragePath: string | undefined;
  let docFileName: string | undefined;
  if (
    data.supportingDocBase64 &&
    data.supportingDocFileName &&
    data.supportingDocMimeType
  ) {
    if (!ALLOWED_DOC_MIMES.has(data.supportingDocMimeType)) {
      return NextResponse.json(
        {
          error:
            "Supporting medical document must be a PDF, JPEG, PNG, or plain text file.",
        },
        { status: 400 }
      );
    }
    const approxBytes = Math.ceil((data.supportingDocBase64.length * 3) / 4);
    if (approxBytes > MAX_DOC_BYTES) {
      return NextResponse.json(
        { error: "Supporting medical document exceeds the 5 MB limit." },
        { status: 400 }
      );
    }
    const safeName = data.supportingDocFileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    docStoragePath = `evidence/requests/${requestId}/${safeName}`;
    docFileName = safeName;
    await store.saveEvidenceBlob({
      path: docStoragePath,
      fileName: safeName,
      mimeType: data.supportingDocMimeType,
      size: approxBytes,
      base64: data.supportingDocBase64,
      ownerUid: user.uid,
      entityType: "donation",
      createdAt: nowIso,
    });
  }

  // Hospital verification workflow:
  // Patient/requester submissions ALWAYS start at `pending_hospital_verification`
  // (or `pending_review` if duplicate-flagged). No donor notifications go out
  // until an authorized hospital approves & confirms component/group/urgency!
  const isFlagged = Boolean(dup);
  const canAutoStartMatching =
    !isFlagged &&
    isVerifiedHospitalCreator &&
    !isUnknownGroup &&
    !isUnconfirmedComponent;

  const initialStatus: BloodRequest["status"] = isFlagged
    ? "pending_review"
    : canAutoStartMatching
      ? "matching"
      : "pending_hospital_verification";

  const newRequest: BloodRequest = {
    id: requestId,
    requesterUid: user.uid,
    requesterName: data.requesterName,
    patientName: data.patientName?.trim() || data.requesterName,
    contactPhone: data.contactPhone,
    hospitalName: data.hospitalName,
    hospitalInstitutionId: data.hospitalInstitutionId,
    hospitalReferenceId: data.hospitalReferenceId?.trim() || undefined,
    locality: data.locality,
    location: { lat: data.lat, lng: data.lng },
    bloodGroup: resolvedBloodGroup,
    bloodGroupUnknown: isUnknownGroup,
    bloodComponent: data.bloodComponent,
    bloodComponentOther: data.bloodComponentOther?.trim() || undefined,
    unitsRequested: data.unitsRequested,
    neededByDate: data.neededByDate,
    neededByTime: data.neededByTime?.trim() || undefined,
    urgency: data.urgency,
    notes: data.notes,
    supportingDocFileName: docFileName,
    supportingDocStoragePath: docStoragePath,
    status: initialStatus,
    currentRadiusKm: 5,
    escalationStage: 1,
    customStage2Minutes: data.customStage2Minutes,
    customStage3Minutes: data.customStage3Minutes,
    hospitalVerifiedByUid: canAutoStartMatching ? user.uid : undefined,
    hospitalVerifiedByName: canAutoStartMatching ? user.displayName : undefined,
    hospitalVerifiedAt: canAutoStartMatching ? nowIso : undefined,
    matchingStartedAt: canAutoStartMatching ? nowIso : undefined,
    expiresAt,
    duplicateOfRequestId: dup?.duplicate.id,
    flaggedReason: dup?.reason,
    idempotencyKey: data.idempotencyKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.saveBloodRequest(newRequest);

  const compLabel = getBloodComponentLabel(
    newRequest.bloodComponent,
    newRequest.bloodComponentOther
  );

  let matchResult = null;
  if (isFlagged) {
    const allUsers = await store.listUsers();
    for (const u of allUsers) {
      if (u.role === "admin") {
        await store.createNotificationIfAbsent({
          id: randomId("notif", 8),
          userUid: u.uid,
          eventKey: `flagged:${newRequest.id}`,
          type: "request_flagged",
          title: `Duplicate review requested (${newRequest.id})`,
          body: `${newRequest.bloodGroupUnknown ? "Unknown group" : newRequest.bloodGroup} ${compLabel} at ${newRequest.hospitalName}. ${dup?.reason ?? ""}`,
          relatedRequestId: newRequest.id,
          link: "/dashboard/admin",
          read: false,
          createdAt: nowIso,
        });
      }
    }
  } else if (canAutoStartMatching) {
    matchResult = await runMatchingForRequest(newRequest, now);
  } else {
    // Notify the assigned hospital (or all verified hospitals/admins if unlinked) to verify
    const notifyUids = new Set<string>();
    if (newRequest.hospitalInstitutionId) {
      const targetInst = await store.getInstitution(newRequest.hospitalInstitutionId);
      if (targetInst) notifyUids.add(targetInst.ownerUid);
    }
    const allUsers = await store.listUsers();
    for (const u of allUsers) {
      if (u.role === "admin") notifyUids.add(u.uid);
      if (!newRequest.hospitalInstitutionId && (u.role === "hospital" || u.role === "blood_bank")) {
        notifyUids.add(u.uid);
      }
    }
    for (const targetUid of notifyUids) {
      await store.createNotificationIfAbsent({
        id: randomId("notif", 8),
        userUid: targetUid,
        eventKey: `hospital_verify:${newRequest.id}:${targetUid}`,
        type: "request_status",
        title: `Verification needed: ${newRequest.id} (${compLabel})`,
        body: `${newRequest.hospitalName} • ${newRequest.unitsRequested} unit(s) of ${newRequest.bloodGroupUnknown ? "Unknown group" : newRequest.bloodGroup} ${compLabel} (${newRequest.urgency}). Approve before donor matching begins.`,
        relatedRequestId: newRequest.id,
        link: `/requests/${newRequest.id}`,
        read: false,
        createdAt: nowIso,
      });
    }
  }

  return NextResponse.json(
    {
      ok: true,
      request: newRequest,
      matchResult,
      flaggedForReview: isFlagged,
      pendingHospitalVerification: initialStatus === "pending_hospital_verification",
    },
    { status: 201 }
  );
}
