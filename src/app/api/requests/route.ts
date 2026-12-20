import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { generateRequestId, getStore } from "@/lib/db";
import { findSuspectedDuplicate } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { runMatchingForRequest } from "@/lib/services/matching-service";
import { createRequestSchema } from "@/lib/services/validation";
import type { BloodRequest } from "@/lib/types";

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
      return NextResponse.json({ ok: true, requests: [], verificationPending: true });
    }
    scoped = all.filter(
      (r) =>
        r.status === "matching" ||
        r.status === "in_progress" ||
        r.hospitalInstitutionId === inst.id ||
        r.fulfilledByInstitutionId === inst.id
    );
  } else if (user.role === "donor") {
    const donorResponses = await store.listResponsesForDonor(user.uid);
    const reqIds = new Set(donorResponses.map((d) => d.requestId));
    scoped = all.filter((r) => reqIds.has(r.id));
  }

  // Enrich with safe response counts (never exposing donor contact details in list)
  const enriched = await Promise.all(
    scoped.map(async (req) => {
      const responses = await store.listResponsesForRequest(req.id);
      return {
        ...req,
        // Never leak requester phone to uninvolved donors
        contactPhone:
          user.role === "admin" ||
          req.requesterUid === user.uid ||
          user.role === "hospital" ||
          user.role === "blood_bank"
            ? req.contactPhone
            : undefined,
        counts: {
          invited: responses.length,
          accepted: responses.filter((r) => r.status === "accepted").length,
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
  if (user.role !== "patient" && user.role !== "hospital" && user.role !== "blood_bank" && user.role !== "admin") {
    return NextResponse.json(
      { error: "Only patients, caregivers, or verified institutions can create blood requests." },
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
      { error: parsed.error.issues[0]?.message ?? "Check all required request fields." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const store = getStore();

  // Check idempotency key so repeated taps never create two records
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

  // Check for suspected duplicates among active requests
  const allRequests = await store.listBloodRequests();
  const dup = findSuspectedDuplicate(
    {
      requesterUid: user.uid,
      hospitalName: data.hospitalName,
      bloodGroup: data.bloodGroup,
      unitsRequested: data.unitsRequested,
      neededByDate: data.neededByDate,
      location: { lat: data.lat, lng: data.lng },
    },
    allRequests
  );

  // If duplicate found and user hasn't asked to submit for admin review, return conflict with reopen option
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
  const neededEnd = new Date(`${data.neededByDate}T23:59:59+05:30`);
  const defaultExpiry = new Date(now.getTime() + 24 * 3600 * 1000);
  const expiresAt =
    !Number.isNaN(neededEnd.getTime()) && neededEnd.getTime() > now.getTime()
      ? neededEnd.toISOString()
      : defaultExpiry.toISOString();

  const requestId = await generateRequestId();
  const isFlagged = Boolean(dup);

  const newRequest: BloodRequest = {
    id: requestId,
    requesterUid: user.uid,
    requesterName: data.requesterName,
    contactPhone: data.contactPhone,
    hospitalName: data.hospitalName,
    hospitalInstitutionId: data.hospitalInstitutionId,
    locality: data.locality,
    location: { lat: data.lat, lng: data.lng },
    bloodGroup: data.bloodGroup,
    unitsRequested: data.unitsRequested,
    neededByDate: data.neededByDate,
    urgency: data.urgency,
    notes: data.notes,
    status: isFlagged ? "pending_review" : "matching",
    currentRadiusKm: 5,
    escalationStage: 1,
    matchingStartedAt: isFlagged ? undefined : nowIso,
    expiresAt,
    duplicateOfRequestId: dup?.duplicate.id,
    flaggedReason: dup?.reason,
    idempotencyKey: data.idempotencyKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await store.saveBloodRequest(newRequest);

  let matchResult = null;
  if (isFlagged) {
    // Hold for admin review; NEVER start matching before approval!
    const allUsers = await store.listUsers();
    for (const u of allUsers) {
      if (u.role === "admin") {
        await store.createNotificationIfAbsent({
          id: randomId("notif", 8),
          userUid: u.uid,
          eventKey: `flagged:${newRequest.id}`,
          type: "request_flagged",
          title: `Duplicate review requested (${newRequest.id})`,
          body: `${newRequest.bloodGroup} at ${newRequest.hospitalName}. ${dup?.reason ?? ""}`,
          relatedRequestId: newRequest.id,
          link: "/dashboard/admin",
          read: false,
          createdAt: nowIso,
        });
      }
    }
  } else {
    matchResult = await runMatchingForRequest(newRequest, now);
  }

  return NextResponse.json(
    {
      ok: true,
      request: newRequest,
      matchResult,
      flaggedForReview: isFlagged,
    },
    { status: 201 }
  );
}
