import { NextResponse } from "next/server";
import {
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  getNextExpandingRadius,
  isWithinKarnataka,
  normalizeBloodGroup,
} from "@/lib/domain/blood";
import {
  countAvailableCompatibleDonors,
  queryPublicStock,
  summarizeVerifiedCentresFromOrigin,
} from "@/lib/services/stock-service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const groupParam = searchParams.get("group");
  const localityParam = searchParams.get("locality")?.trim() ?? "";
  const districtParam = searchParams.get("district")?.trim() ?? "";
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const maxKmParam = searchParams.get("maxKm") ?? searchParams.get("radius");
  const sortParam = searchParams.get("sort");
  const includeUnverified = searchParams.get("includeUnverified") === "true";

  const matchedDistrict = districtParam
    ? findDistrictByName(districtParam)
    : null;
  if (districtParam && !matchedDistrict) {
    return NextResponse.json(
      {
        error: `Unknown district "${districtParam}". Choose one of the 31 Karnataka districts.`,
      },
      { status: 400 }
    );
  }

  const bloodGroup =
    groupParam && groupParam.toLowerCase() !== "all groups" && groupParam.toLowerCase() !== "all"
      ? normalizeBloodGroup(groupParam)
      : null;

  let origin = MANDYA_CENTER;
  if (latParam !== null || lngParam !== null) {
    if (latParam === null || lngParam === null || latParam.trim() === "" || lngParam.trim() === "") {
      return NextResponse.json(
        { error: "Provide both latitude and longitude values." },
        { status: 400 }
      );
    }
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return NextResponse.json(
        { error: "Enter valid latitude (-90 to 90) and longitude (-180 to 180)." },
        { status: 400 }
      );
    }
    origin = { lat, lng };
  } else if (localityParam) {
    const match = findPlaceByName(localityParam);
    if (!match) {
      return NextResponse.json(
        {
          error: `Unknown locality "${localityParam}". Choose a listed Karnataka city/locality or provide valid latitude and longitude.`,
        },
        { status: 400 }
      );
    }
    origin = { lat: match.lat, lng: match.lng };
  } else if (matchedDistrict) {
    origin = { lat: matchedDistrict.lat, lng: matchedDistrict.lng };
  }

  let maxDistanceKm: number | undefined;
  if (maxKmParam !== null && maxKmParam.trim() !== "") {
    const parsedMax = Number(maxKmParam);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      return NextResponse.json(
        { error: "Radius must be a positive number of kilometres." },
        { status: 400 }
      );
    }
    maxDistanceKm = parsedMax;
  }

  const sortBy = sortParam === "distance" ? "distance" : "freshness";

  const [results, summary, availableDonorCount] = await Promise.all([
    queryPublicStock({
      bloodGroup,
      origin,
      maxDistanceKm,
      district: matchedDistrict?.name ?? null,
      includeUnverified,
      sortBy,
    }),
    summarizeVerifiedCentresFromOrigin(
      origin,
      maxDistanceKm,
      matchedDistrict?.name ?? null
    ),
    countAvailableCompatibleDonors({
      origin,
      maxDistanceKm,
      bloodGroup,
    }),
  ]);

  const centresInRange = new Set(results.map((r) => r.institutionId)).size;

  return NextResponse.json({
    ok: true,
    origin,
    inKarnataka: isWithinKarnataka(origin),
    district: matchedDistrict?.name ?? null,
    bloodGroup: bloodGroup ?? "ALL",
    radiusKm: maxDistanceKm ?? null,
    nextStepRadiusKm:
      maxDistanceKm !== undefined ? getNextExpandingRadius(maxDistanceKm) : null,
    sort: sortBy,
    queriedAt: new Date().toISOString(),
    centresInRange,
    totalVerifiedCentres: summary.totalVerifiedCentres,
    nearestOutsideRadius:
      centresInRange === 0 ? summary.nearestCentre : null,
    nextOutsideRadius: summary.nextOutsideCentre,
    districtBreakdown: summary.districtBreakdown,
    donorSummary: {
      availableCount: availableDonorCount,
      bloodGroupChecked: bloodGroup ?? "ALL",
      radiusKm: maxDistanceKm ?? null,
    },
    results,
  });
}
