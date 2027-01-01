import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getEscalationTimings } from "@/lib/env";
import { getBloodComponentLabel, haversineKm } from "@/lib/domain/blood";
import { isIntervalEligible } from "@/lib/domain/matching";
import { z } from "zod";
import { bloodGroupSchema } from "@/lib/services/validation";

const updateDonorSchema = z.object({
  action: z
    .enum(["confirm_availability", "pause_availability", "update_profile"])
    .default("update_profile"),
  phone: z.string().trim().min(7).max(25).optional(),
  locality: z.string().trim().min(2).max(100).optional(),
  bloodGroup: bloodGroupSchema.optional(),
  locationConsent: z.boolean().optional(),
  preferredContact: z.enum(["phone", "email", "sms"]).optional(),
  notificationOptIn: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  achievementsPublic: z.boolean().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "donor") {
    return NextResponse.json({ error: "Donor access required." }, { status: 403 });
  }

  const store = getStore();
  const [profile, responses, donations, certificates, screening] =
    await Promise.all([
      store.getDonorProfile(user.uid),
      store.listResponsesForDonor(user.uid),
      store.listDonationRecords(),
      store.listCertificatesForDonor(user.uid),
      store.listScreeningRecords(user.uid),
    ]);

  const myDonations = donations.filter((d) => d.donorUid === user.uid);
  const allRequests = await store.listBloodRequests();
  const reqMap = new Map(allRequests.map((r) => [r.id, r]));

  const invitations = responses.map((resp) => {
    const req = reqMap.get(resp.requestId);
    return {
      ...resp,
      requestSummary: req
        ? {
            id: req.id,
            hospitalName: req.hospitalName,
            locality: req.locality,
            bloodGroup: req.bloodGroup,
            unitsRequested: req.unitsRequested,
            urgency: req.urgency,
            status: req.status,
            neededByDate: req.neededByDate,
            expiresAt: req.expiresAt,
          }
        : null,
    };
  });

  // Never send exact home coordinates inside unnecessary summary contexts; donor owns their own profile here.
  const nearbyRequests = profile
    ? allRequests
        .filter((r) => r.status === "matching" || r.status === "in_progress")
        .map((r) => ({
          id: r.id,
          hospitalName: r.hospitalName,
          locality: r.locality,
          bloodGroup: r.bloodGroup,
          bloodGroupUnknown: Boolean(r.bloodGroupUnknown),
          bloodComponentLabel: getBloodComponentLabel(
            r.bloodComponent,
            r.bloodComponentOther
          ),
          unitsRequested: r.unitsRequested,
          urgency: r.urgency,
          neededByDate: r.neededByDate,
          distanceKm: Number(haversineKm(profile.location, r.location).toFixed(1)),
          alreadyInvited: responses.some((resp) => resp.requestId === r.id),
        }))
        .filter((r) => r.distanceKm <= 100)
        .sort((a, b) => a.distanceKm - b.distanceKm)
    : [];

  return NextResponse.json({
    ok: true,
    profile,
    invitations,
    nearbyRequests,
    donations: myDonations,
    certificates,
    screeningHistory: screening,
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "donor") {
    return NextResponse.json({ error: "Donor access required." }, { status: 403 });
  }

  const store = getStore();
  const profile = await store.getDonorProfile(user.uid);
  if (!profile) {
    return NextResponse.json({ error: "Donor profile not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = updateDonorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const now = new Date();
  const { availabilityTtlHours } = getEscalationTimings();

  if (d.action === "confirm_availability") {
    // STRICT CRITERIA GATE: donor must pass preliminary eligibility check before applying to donate
    if (profile.screeningStatus !== "basic_criteria_satisfied") {
      return NextResponse.json(
        {
          error:
            "Please complete and pass the preliminary eligibility criteria check before applying to donate or marking yourself available.",
          requiresEligibility: true,
        },
        { status: 403 }
      );
    }
    if (!isIntervalEligible(profile, now)) {
      return NextResponse.json(
        {
          error:
            "Your post-donation deferral period has not elapsed yet. Wait until the required interval passes before donating again.",
        },
        { status: 403 }
      );
    }
    profile.available = true;
    profile.pausedByDonor = false;
    profile.availabilityConfirmedAt = now.toISOString();
    profile.availabilityExpiresAt = new Date(
      now.getTime() + availabilityTtlHours * 3600 * 1000
    ).toISOString();
  } else if (d.action === "pause_availability") {
    profile.available = false;
    profile.pausedByDonor = true;
  } else {
    if (d.phone !== undefined) profile.phone = d.phone;
    if (d.locality !== undefined) profile.locality = d.locality;
    if (d.bloodGroup !== undefined) profile.bloodGroup = d.bloodGroup;
    if (d.locationConsent !== undefined) profile.locationConsent = d.locationConsent;
    if (d.preferredContact !== undefined) profile.preferredContact = d.preferredContact;
    if (d.notificationOptIn !== undefined) profile.notificationOptIn = d.notificationOptIn;
    if (d.pushEnabled !== undefined) profile.pushEnabled = d.pushEnabled;
    if (d.achievementsPublic !== undefined) profile.achievementsPublic = d.achievementsPublic;
    if (d.lat !== undefined && d.lng !== undefined) {
      profile.location = { lat: d.lat, lng: d.lng };
    }
  }

  profile.updatedAt = now.toISOString();
  await store.saveDonorProfile(profile);
  return NextResponse.json({ ok: true, profile });
}
