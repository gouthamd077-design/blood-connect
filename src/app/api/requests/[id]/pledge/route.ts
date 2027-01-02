import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { haversineKm } from "@/lib/domain/blood";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const pledgeSchema = z.object({
  consentToShareContact: z.literal(true, {
    error: "Please confirm your consent to share contact details.",
  }),
});

/**
 * Allows ANY eligible registered donor (regardless of whether their user.role is
 * "patient" or "donor") to click "I Can Donate" on a live hospital-verified request.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = pledgeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Consent required." },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const store = getStore();
  const [bloodReq, donor] = await Promise.all([
    store.getBloodRequest(id),
    store.getDonorProfile(user.uid),
  ]);

  if (!bloodReq) {
    return NextResponse.json({ error: "Blood request not found." }, { status: 404 });
  }
  if (bloodReq.requesterUid === user.uid) {
    return NextResponse.json(
      { error: "You cannot accept your own blood request." },
      { status: 400 }
    );
  }
  if (bloodReq.status !== "matching" && bloodReq.status !== "in_progress") {
    return NextResponse.json(
      { error: "This request is no longer active." },
      { status: 400 }
    );
  }
  if (!donor) {
    return NextResponse.json(
      {
        error: "Complete your donor registration before responding to a request.",
        needsDonorRegistration: true,
      },
      { status: 403 }
    );
  }
  if (donor.screeningStatus !== "basic_criteria_satisfied") {
    return NextResponse.json(
      {
        error:
          "Please complete and pass the preliminary eligibility questionnaire first.",
        needsEligibility: true,
      },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const distanceKm = Number(haversineKm(bloodReq.location, donor.location).toFixed(1));
  const responseId = `${bloodReq.id}_${donor.uid}`;
  const existing = await store.getDonorResponse(bloodReq.id, donor.uid);

  const saved = await store.saveDonorResponse({
    id: responseId,
    requestId: bloodReq.id,
    donorUid: donor.uid,
    donorName: donor.name,
    donorBloodGroup: donor.bloodGroup,
    distanceKm,
    radiusStageKm: bloodReq.currentRadiusKm || 5,
    status: "accepted",
    consentToShareContact: true,
    sharedContactPhone: donor.phone,
    sharedContactEmail: donor.email,
    sharedWithName: `${bloodReq.requesterName} / ${bloodReq.hospitalName}`,
    invitedAt: existing?.invitedAt ?? nowIso,
    respondedAt: nowIso,
  });

  await store.createNotificationIfAbsent({
    id: randomId("notif", 8),
    userUid: bloodReq.requesterUid,
    eventKey: `pledge:${bloodReq.id}:${donor.uid}`,
    type: "donor_accepted",
    title: `${donor.name} offered to donate for ${bloodReq.id}`,
    body: `${donor.name} (${donor.bloodGroup}, ~${distanceKm} km) clicked "I Can Donate" and consented to share contact details while the request stays open.`,
    relatedRequestId: bloodReq.id,
    link: `/requests/${bloodReq.id}`,
    read: false,
    createdAt: nowIso,
  });

  try {
    const { getBackendMode } = await import("@/lib/env");
    if (getBackendMode() === "supabase") {
      const sbUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
      const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (sbUrl && sbKey) {
        const { createClient } = await import("@supabase/supabase-js");
        const sb = createClient(sbUrl, sbKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        await sb.from("bc_private_contact_details").upsert({
          id: responseId,
          request_id: bloodReq.id,
          donor_uid: donor.uid,
          requester_uid: bloodReq.requesterUid,
          requester_name: bloodReq.requesterName,
          requester_phone: bloodReq.contactPhone,
          donor_name: donor.name,
          donor_phone: donor.phone,
          consent_active: true,
          updated_at: nowIso,
        });
      }
    }
  } catch {
    // Best-effort mirror to private contact table
  }

  return NextResponse.json({
    ok: true,
    response: saved,
    authorisedContact: {
      name: bloodReq.requesterName,
      phone: bloodReq.contactPhone,
    },
  });
}
