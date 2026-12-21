import { NextResponse } from "next/server";
import { getDashboardPathForRole, getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { BLOOD_GROUPS } from "@/lib/domain/blood";
import { getEscalationTimings } from "@/lib/env";
import { randomId } from "@/lib/security/password";
import { z } from "zod";
import { bloodGroupSchema } from "@/lib/services/validation";

const finiteCoord = (min: number, max: number) =>
  z.number().finite().min(min).max(max).optional();

const onboardingSchema = z.object({
  role: z.enum(["donor", "patient", "hospital", "blood_bank"]),
  displayName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(25),
  city: z.string().trim().min(2, "Enter your city or district.").max(80),
  locality: z.string().trim().max(100).optional(),
  lat: finiteCoord(-90, 90),
  lng: finiteCoord(-180, 180),
  consentAccepted: z.literal(true),
  bloodGroup: bloodGroupSchema.optional(),
  locationConsent: z.boolean().optional(),
  legalName: z.string().trim().min(2).max(160).optional(),
  registrationNumber: z.string().trim().min(3).max(80).optional(),
  address: z.string().trim().min(5).max(240).optional(),
});

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Complete all required fields." },
      { status: 400 }
    );
  }

  const d = parsed.data;

  if (d.role === "donor" && !d.bloodGroup) {
    return NextResponse.json(
      { error: "Select your blood group to create a donor profile." },
      { status: 400 }
    );
  }

  if (
    (d.role === "donor" || d.role === "hospital" || d.role === "blood_bank") &&
    (d.lat === undefined || d.lng === undefined)
  ) {
    return NextResponse.json(
      {
        error:
          "Provide valid location coordinates (choose a Karnataka city/locality, enter latitude/longitude, or confirm your map pin) before continuing.",
      },
      { status: 400 }
    );
  }

  if (
    (d.role === "hospital" || d.role === "blood_bank") &&
    (!d.legalName || !d.registrationNumber || !d.address)
  ) {
    return NextResponse.json(
      {
        error:
          "Provide the institution legal name, registration number, and address.",
      },
      { status: 400 }
    );
  }

  const store = getStore();
  const user = await store.getUserByUid(session.uid);
  if (!user) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (user.onboardingComplete) {
    return NextResponse.json({
      ok: true,
      redirectTo: getDashboardPathForRole(user.role),
    });
  }

  const now = new Date();
  const nowIso = now.toISOString();

  user.role = d.role;
  user.displayName = d.displayName;
  user.phone = d.phone;
  user.onboardingComplete = true;
  user.updatedAt = nowIso;
  await store.saveUser(user);

  if (d.role === "patient") {
    await store.savePatientProfile({
      uid: user.uid,
      name: d.displayName,
      email: user.email,
      phone: d.phone,
      city: d.city,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } else if (d.role === "donor") {
    const { availabilityTtlHours } = getEscalationTimings();
    await store.saveDonorProfile({
      uid: user.uid,
      name: d.displayName,
      email: user.email,
      phone: d.phone,
      bloodGroup: d.bloodGroup!,
      city: d.city,
      locality: d.locality?.trim() || d.city,
      location: {
        lat: d.lat!,
        lng: d.lng!,
      },
      locationConsent: Boolean(d.locationConsent),
      preferredContact: "phone",
      available: false,
      availabilityExpiresAt: new Date(
        now.getTime() + availabilityTtlHours * 3600 * 1000
      ).toISOString(),
      pausedByDonor: false,
      screeningStatus: "not_completed",
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } else {
    const instId = randomId("inst", 8);
    await store.saveInstitution({
      id: instId,
      ownerUid: user.uid,
      type: d.role,
      legalName: d.legalName!,
      registrationNumber: d.registrationNumber!,
      representativeName: d.displayName,
      address: d.address!,
      locality: d.locality?.trim() || d.city,
      city: d.city,
      location: {
        lat: d.lat!,
        lng: d.lng!,
      },
      contactPhone: d.phone,
      contactEmail: user.email,
      verificationStatus: "pending_verification",
      clinicalPermissionsGranted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    for (const bg of BLOOD_GROUPS) {
      await store.updateStockAtomic({
        institutionId: instId,
        bloodGroup: bg,
        availableUnits: null,
        reservedUnits: 0,
        issuedUnits: 0,
        expectedVersion: 0,
        updatedByUid: user.uid,
        updatedByName: d.displayName,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    redirectTo: getDashboardPathForRole(d.role),
  });
}
