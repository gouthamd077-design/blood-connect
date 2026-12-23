import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/env";
import { randomId } from "@/lib/security/password";
import { getCampsSupabaseClient, listUpcomingCamps } from "@/lib/services/camps-service";
import { z } from "zod";

const createCampSchema = z.object({
  title: z.string().trim().min(3).max(140),
  organizerName: z.string().trim().min(2).max(140),
  venue: z.string().trim().min(3).max(200),
  district: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80).default("Karnataka"),
  campDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().trim().min(2).max(20),
  endTime: z.string().trim().min(2).max(20),
  contactPhone: z.string().trim().max(30).optional(),
  registrationUrl: z.string().trim().url().optional().or(z.literal("")),
  notes: z.string().trim().max(400).optional(),
});

export async function GET() {
  const camps = await listUpcomingCamps();
  return NextResponse.json({ ok: true, camps });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (
    !user ||
    (user.role !== "admin" &&
      !(
        (user.role === "hospital" || user.role === "blood_bank") &&
        user.institutionStatus === "verified"
      ))
  ) {
    return NextResponse.json(
      { error: "Only verified blood banks, hospitals, or admins can publish camps." },
      { status: 403 }
    );
  }
  if (getBackendMode() !== "supabase") {
    return NextResponse.json(
      { error: "Camp publishing requires Supabase Postgres persistence." },
      { status: 400 }
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = createCampSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check camp details." },
      { status: 400 }
    );
  }
  const sb = getCampsSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
  }
  const id = randomId("camp", 8);
  const { error } = await sb.from("bc_donation_camps").insert({
    id,
    title: parsed.data.title,
    organizer_name: parsed.data.organizerName,
    venue: parsed.data.venue,
    district: parsed.data.district,
    state: parsed.data.state,
    camp_date: parsed.data.campDate,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    contact_phone: parsed.data.contactPhone || null,
    registration_url: parsed.data.registrationUrl || null,
    notes: parsed.data.notes || null,
    verified: user.role === "admin",
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id, verified: user.role === "admin" }, { status: 201 });
}
