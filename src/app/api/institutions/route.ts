import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { MANDYA_CENTER, haversineKm } from "@/lib/domain/blood";

export async function GET() {
  const store = getStore();
  const institutions = await store.listInstitutions();
  const listed = institutions
    .filter((i) => i.verificationStatus === "verified")
    .map((i) => ({
      id: i.id,
      type: i.type,
      legalName: i.legalName,
      locality: i.locality,
      address: i.address,
      city: i.city,
      location: i.location,
      contactPhone: i.contactPhone,
      hours: i.hours,
      distanceKm: haversineKm(MANDYA_CENTER, i.location),
      verified: true,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return NextResponse.json({ ok: true, institutions: listed });
}
