import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBloodComponentLabel, haversineKm } from "@/lib/domain/blood";
import { isIntervalEligible } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const inviteSchema = z.object({
  donorUid: z.string().trim().min(1),
  message: z.string().trim().max(300).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { id } = await context.params;
  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) return NextResponse.json({ error: "Request not found." }, { status: 404 });

  const isOwner = bloodReq.requesterUid === user.uid;
  const isAdmin = user.role === "admin";
  let isVerifiedInst = false;
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    isVerifiedInst = Boolean(inst && inst.verificationStatus === "verified");
  }
  if (!isOwner && !isAdmin && !isVerifiedInst) {
    return NextResponse.json({ error: "Not authorized to invite donors." }, { status: 403 });
  }
  if (bloodReq.status !== "matching" && bloodReq.status !== "in_progress") {
    return NextResponse.json(
      { error: "Only hospital-verified active requests can invite donors." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid donorUid required." }, { status: 400 });
  }

  const donor = await store.getDonorProfile(parsed.data.donorUid);
  if (!donor) return NextResponse.json({ error: "Donor not found." }, { status: 404 });
  if (!donor.locationConsent || !donor.notificationOptIn) {
    return NextResponse.json(
      { error: "This donor has not opted in to notifications or location matching." },
      { status: 403 }
    );
  }
  if (donor.screeningStatus !== "basic_criteria_satisfied" || !isIntervalEligible(donor)) {
    return NextResponse.json(
      { error: "This donor has not passed eligibility criteria or is in a recovery interval." },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const distanceKm = haversineKm(bloodReq.location, donor.location);
  const created = await store.createDonorInvitationIfAbsent({
    id: `${bloodReq.id}_${donor.uid}`,
    requestId: bloodReq.id,
    donorUid: donor.uid,
    donorName: donor.name,
    donorBloodGroup: donor.bloodGroup,
    distanceKm,
    radiusStageKm: bloodReq.currentRadiusKm,
    status: "invited",
    consentToShareContact: false,
    invitedAt: nowIso,
    notes: parsed.data.message,
  });

  if (created) {
    const compLabel = getBloodComponentLabel(
      bloodReq.bloodComponent,
      bloodReq.bloodComponentOther
    );
    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: donor.uid,
      eventKey: `invite:${bloodReq.id}:${donor.uid}`,
      type: "donor_invitation",
      title: `Emergency blood request near you (${bloodReq.bloodGroup})`,
      body: `${bloodReq.bloodGroup} ${compLabel} required at ${bloodReq.hospitalName}. Approximate distance: ${distanceKm.toFixed(1)} km. Are you willing to donate?${parsed.data.message ? ` Note: ${parsed.data.message}` : ""}`,
      relatedRequestId: bloodReq.id,
      link: "/dashboard/donor",
      read: false,
      createdAt: nowIso,
    });
  }

  return NextResponse.json({
    ok: true,
    alreadyInvited: !created,
    distanceKm,
  });
}
