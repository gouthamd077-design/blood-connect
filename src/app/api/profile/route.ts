import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBackendMode } from "@/lib/env";
import { randomId } from "@/lib/security/password";
import { getCampsSupabaseClient } from "@/lib/services/camps-service";
import { z } from "zod";

const updateSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(7).max(25).optional(),
  language: z.enum(["en", "kn", "hi"]).optional(),
});

const saveBankSchema = z.object({
  bankId: z.string().trim().min(1),
  bankName: z.string().trim().min(2).max(160),
  district: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const store = getStore();
  const [fullUser, donorProfile] = await Promise.all([
    store.getUserByUid(user.uid),
    store.getDonorProfile(user.uid),
  ]);

  let savedBanks: unknown[] = [];
  if (getBackendMode() === "supabase") {
    const sb = getCampsSupabaseClient();
    if (sb) {
      const { data } = await sb
        .from("bc_saved_banks")
        .select("*")
        .eq("user_uid", user.uid)
        .order("created_at", { ascending: false });
      savedBanks = data ?? [];
    }
  }

  return NextResponse.json({
    ok: true,
    user: {
      uid: user.uid,
      email: user.email,
      displayName: fullUser?.displayName ?? user.displayName,
      phone: fullUser?.phone ?? "",
      role: user.role,
    },
    donorProfile,
    savedBanks,
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check profile fields." },
      { status: 400 }
    );
  }

  const store = getStore();
  const fullUser = await store.getUserByUid(user.uid);
  if (!fullUser) return NextResponse.json({ error: "User not found." }, { status: 404 });

  if (parsed.data.displayName) fullUser.displayName = parsed.data.displayName;
  if (parsed.data.phone) fullUser.phone = parsed.data.phone;
  fullUser.updatedAt = new Date().toISOString();
  await store.saveUser(fullUser);

  if (parsed.data.language && getBackendMode() === "supabase") {
    const sb = getCampsSupabaseClient();
    if (sb) {
      await sb
        .from("bc_users")
        .update({ language: parsed.data.language })
        .eq("uid", user.uid);
    }
  }

  return NextResponse.json({ ok: true, user: { displayName: fullUser.displayName, phone: fullUser.phone } });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (getBackendMode() !== "supabase") {
    return NextResponse.json({ error: "Saving banks requires Supabase persistence." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = saveBankSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid blood bank details." }, { status: 400 });
  }
  const sb = getCampsSupabaseClient();
  if (!sb) return NextResponse.json({ error: "Database unavailable." }, { status: 500 });

  const { error } = await sb.from("bc_saved_banks").upsert(
    {
      id: randomId("sbank", 8),
      user_uid: user.uid,
      bank_id: parsed.data.bankId,
      bank_name: parsed.data.bankName,
      district: parsed.data.district ?? null,
      state: parsed.data.state ?? null,
    },
    { onConflict: "user_uid,bank_id" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
