import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getBackendMode } from "@/lib/env";
import { randomId } from "@/lib/security/password";
import { getCampsSupabaseClient } from "@/lib/services/camps-service";
import { z } from "zod";

const registerSchema = z.object({
  campId: z.string().trim().min(1),
  attendeePhone: z.string().trim().max(30).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (getBackendMode() !== "supabase") {
    return NextResponse.json({ ok: true, registrations: [] });
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ ok: true, registrations: [] });

  const { data, error } = await sb
    .from("bc_camp_registrations")
    .select("*")
    .eq("user_uid", user.uid)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, registrations: data ?? [] });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (getBackendMode() !== "supabase") {
    return NextResponse.json(
      { error: "Camp registration requires Supabase persistence." },
      { status: 400 }
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid camp ID." }, { status: 400 });
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ error: "Database unavailable." }, { status: 500 });

  const id = randomId("creg", 8);
  const qrToken = `BC-CAMP-${randomId("QR", 4).replace("QR_", "").toUpperCase()}`;

  const { error } = await sb.from("bc_camp_registrations").insert({
    id,
    camp_id: parsed.data.campId,
    user_uid: user.uid,
    attendee_name: user.displayName,
    attendee_phone: parsed.data.attendeePhone || null,
    qr_token: qrToken,
    status: "registered",
  });
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "You are already registered for this camp." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id, qrToken }, { status: 201 });
}
