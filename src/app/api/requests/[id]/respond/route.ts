import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const respondSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
  consentToShareContact: z.boolean().optional(),
  notes: z.string().trim().max(300).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || user.role !== "donor") {
    return NextResponse.json(
      { error: "Only invited donors can respond." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }
  if (bloodReq.status !== "matching" && bloodReq.status !== "in_progress") {
    return NextResponse.json(
      { error: "This request is no longer accepting donor responses." },
      { status: 400 }
    );
  }

  const existing = await store.getDonorResponse(bloodReq.id, user.uid);
  if (!existing) {
    return NextResponse.json(
      { error: "You were not invited to this request." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = respondSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid response payload." }, { status: 400 });
  }

  const donor = await store.getDonorProfile(user.uid);
  if (!donor) {
    return NextResponse.json({ error: "Donor profile missing." }, { status: 404 });
  }

  if (parsed.data.decision === "accepted" && !parsed.data.consentToShareContact) {
    return NextResponse.json(
      {
        error:
          "Please confirm your consent to share your phone number and email with the requester and hospital.",
      },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  existing.status = parsed.data.decision;
  existing.respondedAt = nowIso;
  existing.notes = parsed.data.notes;

  if (parsed.data.decision === "accepted") {
    existing.consentToShareContact = true;
    existing.sharedContactPhone = donor.phone;
    existing.sharedContactEmail = donor.email;
    existing.sharedWithName = `${bloodReq.requesterName} / ${bloodReq.hospitalName}`;

    await store.createNotificationIfAbsent({
      id: randomId("notif", 8),
      userUid: bloodReq.requesterUid,
      eventKey: `accepted:${bloodReq.id}:${donor.uid}`,
      type: "donor_accepted",
      title: `A donor accepted request ${bloodReq.id}`,
      body: `${donor.name} (${donor.bloodGroup}) accepted and consented to share contact details while the request stays open.`,
      relatedRequestId: bloodReq.id,
      link: `/requests/${bloodReq.id}`,
      read: false,
      createdAt: nowIso,
    });
  } else {
    // Private decline — no contact details stored or exposed
    existing.consentToShareContact = false;
    delete existing.sharedContactPhone;
    delete existing.sharedContactEmail;
  }

  await store.saveDonorResponse(existing);
  return NextResponse.json({ ok: true, response: existing });
}
