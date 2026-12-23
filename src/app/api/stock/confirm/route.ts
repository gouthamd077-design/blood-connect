import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/env";
import { randomId } from "@/lib/security/password";
import { getCampsSupabaseClient } from "@/lib/services/camps-service";
import { z } from "zod";

const createSchema = z.object({
  requestId: z.string().trim().optional(),
  institutionId: z.string().trim().min(1),
  institutionName: z.string().trim().min(2).max(160),
  bloodGroup: z.string().trim().min(1).max(12),
  bloodComponent: z.string().trim().min(1).max(40).default("whole_blood"),
  unitsRequested: z.coerce.number().int().min(1).max(20).default(1),
});

const patchSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["confirmed", "partial", "unavailable"]),
  confirmedUnits: z.coerce.number().int().min(0).max(20),
  notes: z.string().trim().max(300).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (getBackendMode() !== "supabase") {
    return NextResponse.json({ ok: true, confirmations: [] });
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ ok: true, confirmations: [] });

  let query = sb
    .from("bc_stock_confirmations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (user.role === "patient" || user.role === "donor") {
    query = query.eq("requester_uid", user.uid);
  }
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, confirmations: data ?? [] });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (getBackendMode() !== "supabase") {
    return NextResponse.json(
      { error: "Stock confirmation requests require Supabase persistence." },
      { status: 400 }
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check confirmation details." },
      { status: 400 }
    );
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ error: "Database unavailable." }, { status: 500 });

  const id = randomId("stkconf", 8);
  const { error } = await sb.from("bc_stock_confirmations").insert({
    id,
    request_id: parsed.data.requestId || null,
    institution_id: parsed.data.institutionId,
    institution_name: parsed.data.institutionName,
    requester_uid: user.uid,
    blood_group: parsed.data.bloodGroup,
    blood_component: parsed.data.bloodComponent,
    units_requested: parsed.data.unitsRequested,
    status: "pending",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (
    !user ||
    (user.role !== "admin" &&
      !(
        (user.role === "blood_bank" || user.role === "hospital") &&
        user.institutionStatus === "verified"
      ))
  ) {
    return NextResponse.json(
      { error: "Only verified blood banks, hospitals, or admins can confirm stock." },
      { status: 403 }
    );
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ error: "Database unavailable." }, { status: 500 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation payload." }, { status: 400 });
  }

  const { error } = await sb
    .from("bc_stock_confirmations")
    .update({
      status: parsed.data.status,
      confirmed_units: parsed.data.confirmedUnits,
      notes: parsed.data.notes ?? null,
      responded_by_uid: user.uid,
      responded_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
