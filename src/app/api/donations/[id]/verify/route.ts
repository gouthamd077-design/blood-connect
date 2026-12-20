import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { generateCertificateId, getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const verifySchema = z.object({
  decision: z.enum(["verified", "rejected", "needs_info"]),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (
    !user ||
    (user.role !== "admin" &&
      user.role !== "hospital" &&
      user.role !== "blood_bank")
  ) {
    return NextResponse.json(
      { error: "Authorized staff or administrator access required." },
      { status: 403 }
    );
  }

  const store = getStore();
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    if (!inst || inst.verificationStatus !== "verified") {
      return NextResponse.json(
        { error: "Unverified institutions cannot verify donation records." },
        { status: 403 }
      );
    }
    if (!inst.clinicalPermissionsGranted) {
      return NextResponse.json(
        { error: "Clinical verification permission has not been granted to your institution." },
        { status: 403 }
      );
    }
  }

  const { id } = await context.params;
  const record = await store.getDonationRecord(id);
  if (!record) {
    return NextResponse.json({ error: "Donation record not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload." }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  record.status = parsed.data.decision;
  record.reviewedByUid = user.uid;
  record.reviewedByName = user.displayName;
  record.reviewNotes = parsed.data.notes;
  record.reviewedAt = nowIso;
  record.updatedAt = nowIso;

  let certificate = null;
  if (parsed.data.decision === "verified") {
    // Issue exactly ONE certificate per verified donation record
    const existingCert = await store.getCertificateByDonation(record.id);
    if (existingCert) {
      certificate = existingCert;
    } else {
      const certId = await generateCertificateId();
      certificate = await store.issueCertificateOnce({
        id: certId,
        donationRecordId: record.id,
        donorUid: record.donorUid,
        donorName: record.donorName,
        facilityName: record.facilityName,
        donationDate: record.donationDate,
        status: "verified",
        issuedAt: nowIso,
      });
    }
    record.certificateId = certificate.id;

    // Update donor last donation metadata
    const donor = await store.getDonorProfile(record.donorUid);
    if (donor) {
      if (!donor.lastDonationDate || record.donationDate > donor.lastDonationDate) {
        donor.lastDonationDate = record.donationDate;
        donor.lastDonationType = record.donationType;
        donor.updatedAt = nowIso;
        await store.saveDonorProfile(donor);
      }
    }
  }

  await store.saveDonationRecord(record);

  await store.saveVerificationRecord({
    id: randomId("ver", 8),
    entityType: "donation",
    entityId: record.id,
    action:
      parsed.data.decision === "verified"
        ? "approved"
        : parsed.data.decision === "rejected"
          ? "rejected"
          : "needs_info",
    reason: parsed.data.notes || `Donation marked ${parsed.data.decision}.`,
    reviewedByUid: user.uid,
    reviewedByName: user.displayName,
    createdAt: nowIso,
  });

  await store.appendAdminLog({
    id: randomId("log", 8),
    actorUid: user.uid,
    actorName: user.displayName,
    actorRole: user.role,
    action: `donation.${parsed.data.decision}`,
    targetType: "donation_record",
    targetId: record.id,
    details: `Donation at ${record.facilityName} marked ${parsed.data.decision}${
      certificate ? ` (certificate ${certificate.id})` : ""
    }.`,
    createdAt: nowIso,
  });

  await store.createNotificationIfAbsent({
    id: randomId("notif", 8),
    userUid: record.donorUid,
    eventKey: `donation_review:${record.id}:${parsed.data.decision}`,
    type: parsed.data.decision === "verified" ? "donation_verified" : "donation_update",
    title:
      parsed.data.decision === "verified"
        ? "You Made a Difference! Donation verified"
        : parsed.data.decision === "rejected"
          ? "Donation record could not be verified"
          : "More information needed for donation record",
    body:
      parsed.data.decision === "verified" && certificate
        ? `Your donation at ${record.facilityName} is verified. Certificate ${certificate.id} is ready to download.`
        : parsed.data.notes || `Status updated to ${parsed.data.decision}.`,
    link: "/dashboard/donor",
    read: false,
    createdAt: nowIso,
  });

  return NextResponse.json({ ok: true, donation: record, certificate });
}
