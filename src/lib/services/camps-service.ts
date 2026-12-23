import { createClient } from "@supabase/supabase-js";
import { getBackendMode } from "../env";
import type { DonationCamp } from "../types";

export function getCampsSupabaseClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function listUpcomingCamps(): Promise<DonationCamp[]> {
  if (getBackendMode() !== "supabase") return [];
  const sb = getCampsSupabaseClient();
  if (!sb) return [];
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await sb
    .from("bc_donation_camps")
    .select("*")
    .eq("verified", true)
    .gte("camp_date", today)
    .order("camp_date", { ascending: true })
    .limit(30);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    title: r.title,
    organizerName: r.organizer_name,
    institutionId: r.institution_id ?? undefined,
    venue: r.venue,
    district: r.district,
    state: r.state,
    campDate: r.camp_date,
    startTime: r.start_time,
    endTime: r.end_time,
    contactPhone: r.contact_phone ?? undefined,
    registrationUrl: r.registration_url ?? undefined,
    notes: r.notes ?? undefined,
    verified: Boolean(r.verified),
    createdAt: r.created_at,
  }));
}
