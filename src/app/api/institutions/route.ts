import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import {
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  haversineKm,
  isWithinKarnataka,
  resolveDistrictForPlace,
} from "@/lib/domain/blood";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const placeParam = (searchParams.get("place") ?? searchParams.get("locality") ?? "").trim();
  const districtParam = (searchParams.get("district") ?? "").trim();
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const maxKmParam = searchParams.get("maxKm") ?? searchParams.get("radius");
  const categoryParam = (
    searchParams.get("category") ??
    searchParams.get("type") ??
    ""
  )
    .trim()
    .toLowerCase();

  if (
    categoryParam &&
    categoryParam !== "all" &&
    categoryParam !== "blood_bank" &&
    categoryParam !== "hospital"
  ) {
    return NextResponse.json(
      { error: 'Category must be "blood_bank", "hospital", or "all".' },
      { status: 400 }
    );
  }
  const categoryFilter =
    categoryParam === "blood_bank" || categoryParam === "hospital"
      ? categoryParam
      : null;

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

  let origin = MANDYA_CENTER;
  let originLabel = "Mandya Centre";

  if (latParam !== null || lngParam !== null) {
    if (
      latParam === null ||
      lngParam === null ||
      latParam.trim() === "" ||
      lngParam.trim() === ""
    ) {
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
    originLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } else if (placeParam) {
    const match = findPlaceByName(placeParam);
    if (!match) {
      return NextResponse.json(
        {
          error: `Unknown place "${placeParam}". Choose a listed Karnataka district/locality or provide valid latitude and longitude.`,
        },
        { status: 400 }
      );
    }
    origin = { lat: match.lat, lng: match.lng };
    originLabel = match.name;
  } else if (matchedDistrict) {
    origin = { lat: matchedDistrict.lat, lng: matchedDistrict.lng };
    originLabel = `${matchedDistrict.name} district`;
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

  const store = getStore();
  const institutions = await store.listInstitutions();
  const allVerifiedAllDistricts = institutions
    .filter(
      (i) =>
        i.verificationStatus === "verified" &&
        (!categoryFilter || i.type === categoryFilter)
    )
    .map((i) => ({
      id: i.id,
      type: i.type,
      legalName: i.legalName,
      locality: i.locality,
      address: i.address,
      city: i.city,
      district: resolveDistrictForPlace(i.city, i.locality),
      location: i.location,
      contactPhone: i.contactPhone,
      hours: i.hours,
      distanceKm: haversineKm(origin, i.location),
      verified: true,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const allVerified = matchedDistrict
    ? allVerifiedAllDistricts.filter(
        (i) => i.district.toLowerCase() === matchedDistrict.name.toLowerCase()
      )
    : allVerifiedAllDistricts;

  const listed =
    maxDistanceKm !== undefined
      ? allVerified.filter((i) => i.distanceKm <= maxDistanceKm)
      : allVerified;

  const districtCountsMap = new Map<
    string,
    { district: string; count: number; closestDistanceKm: number }
  >();
  for (const inst of listed) {
    const existing = districtCountsMap.get(inst.district);
    if (!existing) {
      districtCountsMap.set(inst.district, {
        district: inst.district,
        count: 1,
        closestDistanceKm: inst.distanceKm,
      });
    } else {
      existing.count += 1;
      if (inst.distanceKm < existing.closestDistanceKm) {
        existing.closestDistanceKm = inst.distanceKm;
      }
    }
  }
  const districts = Array.from(districtCountsMap.values()).sort(
    (a, b) => a.closestDistanceKm - b.closestDistanceKm
  );

  const fallbackPool = allVerified.length > 0 ? allVerified : allVerifiedAllDistricts;
  const nearestOutsideRadius =
    listed.length === 0 && fallbackPool.length > 0
      ? {
          id: fallbackPool[0]!.id,
          legalName: fallbackPool[0]!.legalName,
          locality: fallbackPool[0]!.locality,
          city: fallbackPool[0]!.city,
          district: fallbackPool[0]!.district,
          distanceKm: fallbackPool[0]!.distanceKm,
        }
      : null;

  return NextResponse.json({
    ok: true,
    origin,
    originLabel,
    district: matchedDistrict?.name ?? null,
    inKarnataka: isWithinKarnataka(origin),
    radiusKm: maxDistanceKm ?? null,
    category: categoryFilter ?? "all",
    totalVerifiedCentres: allVerifiedAllDistricts.length,
    districts,
    nearestOutsideRadius,
    institutions: listed,
  });
}
