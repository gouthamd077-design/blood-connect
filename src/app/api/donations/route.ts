import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { createDonationSchema } from "@/lib/services/validation";

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/plain",
]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const store = getStore();
  const all = await store.listDonationRecords();

  if (user.role === "admin") {
    return NextResponse.json({ ok: true, donations: all });
  }
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    if (!inst || inst.verificationStatus !== "verified") {
      return NextResponse.json({ ok: true, donations: [] });
    }
    return NextResponse.json({
      ok: true,
      donations: all.filter(
        (d) =>
          d.institutionId === inst.id ||
          d.facilityName.toLowerCase().includes(inst.legalName.toLowerCase()) ||
          d.status === "pending"
      ),
    });
  }
  if (user.role === "donor" || user.role === "patient") {
    return NextResponse.json({
      ok: true,
      donations: all.filter((d) => d.donorUid === user.uid),
    });
  }

  return NextResponse.json({ error: "Not authorized." }, { status: 403 });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (user.role !== "donor" && user.role !== "patient") {
    return NextResponse.json(
      { error: "Only personal donor accounts can submit donation records." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = createDonationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your donation record details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const store = getStore();

  const donorProfile = await store.getDonorProfile(user.uid);
  if (!donorProfile && user.role !== "donor") {
    return NextResponse.json(
      { error: "Complete donor registration before logging a donation." },
      { status: 403 }
    );
  }

  // Prevent duplicate submission for same donor, date, and facility
  const dup = await store.findDuplicateDonation(
    user.uid,
    d.donationDate,
    d.facilityName
  );
  if (dup) {
    return NextResponse.json(
      {
        error: "A donation record for this date and facility already exists.",
        duplicate: true,
        existingRecord: dup,
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const id = randomId("don", 8);
  let evidencePath: string | undefined;
  let evidenceName: string | undefined;

  if (d.evidenceBase64 && d.evidenceFileName && d.evidenceMimeType) {
    if (!ALLOWED_MIMES.has(d.evidenceMimeType)) {
      return NextResponse.json(
        { error: "Evidence must be a PDF, JPEG, PNG, or plain text file." },
        { status: 400 }
      );
    }
    const approxBytes = Math.ceil((d.evidenceBase64.length * 3) / 4);
    if (approxBytes > MAX_BYTES) {
      return NextResponse.json(
        { error: "Evidence file exceeds the 5 MB limit." },
        { status: 400 }
      );
    }
    const safeName = d.evidenceFileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    evidencePath = `evidence/donations/${id}/${safeName}`;
    evidenceName = safeName;
    await store.saveEvidenceBlob({
      path: evidencePath,
      fileName: safeName,
      mimeType: d.evidenceMimeType,
      size: approxBytes,
      base64: d.evidenceBase64,
      ownerUid: user.uid,
      entityType: "donation",
      createdAt: nowIso,
    });
  }

  const record = await store.saveDonationRecord({
    id,
    donorUid: user.uid,
    donorName: user.displayName,
    donationDate: d.donationDate,
    donationType: d.donationType,
    facilityName: d.facilityName,
    institutionId: d.institutionId,
    location: d.location,
    evidenceFileName: evidenceName,
    evidenceStoragePath: evidencePath,
    status: "pending",
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return NextResponse.json({ ok: true, donation: record }, { status: 201 });
}
