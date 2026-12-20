import { NextResponse } from "next/server";
import { MANDYA_CENTER, MANDYA_LOCALITIES, normalizeBloodGroup } from "@/lib/domain/blood";
import { queryPublicStock } from "@/lib/services/stock-service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const groupParam = searchParams.get("group");
  const localityParam = searchParams.get("locality")?.trim().toLowerCase();
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const maxKmParam = searchParams.get("maxKm");
  const includeUnverified = searchParams.get("includeUnverified") === "true";

  const bloodGroup = groupParam ? normalizeBloodGroup(groupParam) : null;

  let origin = MANDYA_CENTER;
  if (latParam && lngParam) {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      origin = { lat, lng };
    }
  } else if (localityParam) {
    const match = MANDYA_LOCALITIES.find(
      (l) =>
        l.name.toLowerCase().includes(localityParam) ||
        l.labelKn.includes(localityParam)
    );
    if (match) {
      origin = { lat: match.lat, lng: match.lng };
    }
  }

  const maxDistanceKm = maxKmParam ? Number(maxKmParam) : undefined;
  const results = await queryPublicStock({
    bloodGroup,
    origin,
    maxDistanceKm:
      maxDistanceKm && Number.isFinite(maxDistanceKm) && maxDistanceKm > 0
        ? maxDistanceKm
        : undefined,
    includeUnverified,
  });

  return NextResponse.json({
    ok: true,
    origin,
    bloodGroup: bloodGroup ?? "ALL",
    queriedAt: new Date().toISOString(),
    results,
  });
}
