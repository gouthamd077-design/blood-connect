import { NextResponse } from "next/server";
import {
  createServerSession,
  getDashboardPathForRole,
  getSessionCookieOptions,
} from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { BLOOD_GROUPS } from "@/lib/domain/blood";
import { getBackendMode, getEscalationTimings } from "@/lib/env";
import { getAdminAuth } from "@/lib/firebase/admin";
import { hashPassword, randomId } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { registerSchema } from "@/lib/services/validation";

const ALLOWED_EVIDENCE_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/plain",
]);
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`register:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again shortly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Explicitly block any attempt to register as admin
  if (
    typeof body === "object" &&
    body !== null &&
    "role" in body &&
    String((body as { role?: unknown }).role).toLowerCase() === "admin"
  ) {
    return NextResponse.json(
      { error: "Administrator accounts are provisioned privately." },
      { status: 403 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your form entries." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const store = getStore();
  const existing = await store.getUserByEmail(data.email);
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists. Try signing in instead." },
      { status: 409 }
    );
  }

  if (data.role === "donor" && !data.bloodGroup) {
    return NextResponse.json(
      { error: "Select your blood group to create a donor profile." },
      { status: 400 }
    );
  }

  if (
    (data.role === "donor" ||
      data.role === "hospital" ||
      data.role === "blood_bank") &&
    (data.lat === undefined || data.lng === undefined)
  ) {
    return NextResponse.json(
      {
        error:
          "Provide valid location coordinates (choose a Karnataka city/locality or confirm your map pin) before registering.",
      },
      { status: 400 }
    );
  }

  if (
    (data.role === "hospital" || data.role === "blood_bank") &&
    (!data.legalName || !data.registrationNumber || !data.address)
  ) {
    return NextResponse.json(
      {
        error:
          "Provide the institution legal name, registration number, and address.",
      },
      { status: 400 }
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();
  let uid = randomId("usr", 10);

  if (getBackendMode() === "firebase") {
    const adminAuth = await getAdminAuth();
    if (!adminAuth) {
      return NextResponse.json(
        { error: "Firebase Admin Auth is not configured." },
        { status: 500 }
      );
    }
    const created = await adminAuth.createUser({
      email: data.email.toLowerCase(),
      password: data.password,
      displayName: data.displayName,
    });
    uid = created.uid;
  }

  const user = await store.saveUser({
    uid,
    email: data.email.toLowerCase(),
    displayName: data.displayName,
    role: data.role,
    phone: data.phone,
    passwordHash:
      getBackendMode() === "firebase" ? undefined : hashPassword(data.password),
    authProvider: "password",
    onboardingComplete: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  if (data.role === "patient") {
    await store.savePatientProfile({
      uid,
      name: data.displayName,
      email: data.email.toLowerCase(),
      phone: data.phone,
      city: data.city,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  } else if (data.role === "donor") {
    const { availabilityTtlHours } = getEscalationTimings();
    await store.saveDonorProfile({
      uid,
      name: data.displayName,
      email: data.email.toLowerCase(),
      phone: data.phone,
      age: data.age,
      bloodGroup: data.bloodGroup!,
      city: data.city,
      locality: data.locality?.trim() || data.city,
      location: {
        lat: data.lat!,
        lng: data.lng!,
      },
      locationConsent: Boolean(data.locationConsent),
      preferredContact: data.preferredContact ?? "phone",
      available: false, // Donor explicitly confirms availability after onboarding/pre-check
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
    let evidencePath: string | undefined;
    let evidenceName: string | undefined;

    if (data.evidenceBase64 && data.evidenceFileName && data.evidenceMimeType) {
      if (!ALLOWED_EVIDENCE_MIMES.has(data.evidenceMimeType)) {
        return NextResponse.json(
          { error: "Evidence file must be a PDF, JPEG, PNG, or plain text file." },
          { status: 400 }
        );
      }
      const approxBytes = Math.ceil((data.evidenceBase64.length * 3) / 4);
      if (approxBytes > MAX_EVIDENCE_BYTES) {
        return NextResponse.json(
          { error: "Evidence file exceeds the 5 MB limit." },
          { status: 400 }
        );
      }
      const safeName = data.evidenceFileName.replace(/[^a-zA-Z0-9._-]/g, "_");
      evidencePath = `evidence/${instId}/${safeName}`;
      evidenceName = safeName;
      await store.saveEvidenceBlob({
        path: evidencePath,
        fileName: safeName,
        mimeType: data.evidenceMimeType,
        size: approxBytes,
        base64: data.evidenceBase64,
        ownerUid: uid,
        entityType: "institution",
        createdAt: nowIso,
      });
    }

    await store.saveInstitution({
      id: instId,
      ownerUid: uid,
      type: data.role,
      legalName: data.legalName!,
      registrationNumber: data.registrationNumber!,
      representativeName: data.displayName,
      address: data.address!,
      locality: data.locality?.trim() || data.city,
      city: data.city,
      location: {
        lat: data.lat!,
        lng: data.lng!,
      },
      contactPhone: data.phone,
      contactEmail: data.email.toLowerCase(),
      hours: data.hours || "Not specified yet",
      verificationStatus: "pending_verification",
      clinicalPermissionsGranted: false,
      evidenceFileName: evidenceName,
      evidenceStoragePath: evidencePath,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Initialize unreported stock slots for all 8 blood groups
    for (const bg of BLOOD_GROUPS) {
      await store.updateStockAtomic({
        institutionId: instId,
        bloodGroup: bg,
        availableUnits: null,
        reservedUnits: 0,
        issuedUnits: 0,
        expectedVersion: 0,
        updatedByUid: uid,
        updatedByName: data.displayName,
      });
    }

    // Notify admins of pending verification
    const allUsers = await store.listUsers();
    for (const u of allUsers) {
      if (u.role === "admin") {
        await store.createNotificationIfAbsent({
          id: randomId("notif", 8),
          userUid: u.uid,
          eventKey: `inst_pending:${instId}`,
          type: "institution_update",
          title: `New institution awaiting verification`,
          body: `${data.legalName} (${data.role === "blood_bank" ? "Blood bank" : "Hospital"}) submitted registration ${data.registrationNumber}.`,
          link: "/dashboard/admin",
          read: false,
          createdAt: nowIso,
        });
      }
    }
  }

  const session = await createServerSession(user.uid);
  const response = NextResponse.json(
    {
      ok: true,
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        onboardingComplete: user.onboardingComplete,
      },
      redirectTo: getDashboardPathForRole(user.role),
    },
    { status: 201 }
  );
  response.cookies.set(
    getSessionCookieOptions(undefined, request).name,
    session.cookieValue,
    getSessionCookieOptions(undefined, request)
  );
  return response;
}
