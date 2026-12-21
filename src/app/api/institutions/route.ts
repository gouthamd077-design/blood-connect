import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import {
  OGD_SOURCE_META,
  OGD_STATES,
  findOgdStateByName,
  formatOgdAddress,
  formatOgdPhone,
  getCenterForOgdState,
  listOgdCentres,
} from "@/lib/db/ogd-directory";
import {
  MANDYA_CENTER,
  findDistrictByName,
  findPlaceByName,
  haversineKm,
  isWithinKarnataka,
  resolveDistrictForPlace,
} from "@/lib/domain/blood";

interface ListedInstitutionItem {
  id: string;
  type: "blood_bank" | "hospital";
  legalName: string;
  locality: string;
  address: string;
  city: string;
  district: string;
  state: string;
  location: { lat: number; lng: number } | null;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  distanceKm: number | null;
  verified: boolean;
  dataSource: "partner" | "ogd_sep_2015";
  locationPrecision: "source" | "district_approx" | "none";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const placeParam = (searchParams.get("place") ?? searchParams.get("locality") ?? "").trim();
  const stateParam = (searchParams.get("state") ?? "").trim();
  const districtParam = (searchParams.get("district") ?? "").trim();
  const qParam = (searchParams.get("q") ?? "").trim().toLowerCase();
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const maxKmParam = searchParams.get("maxKm") ?? searchParams.get("radius");
  const includeDirectory = searchParams.get("includeDirectory") !== "false";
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

  let matchedState: string | null = null;
  if (
    stateParam &&
    stateParam.toLowerCase() !== "all" &&
    stateParam.toLowerCase() !== "all states"
  ) {
    matchedState = findOgdStateByName(stateParam);
    if (!matchedState) {
      return NextResponse.json(
        { error: `Unknown state/UT "${stateParam}". Choose from the listed Indian states and UTs.` },
        { status: 400 }
      );
    }
  }

  const isKarnatakaScope = !matchedState || matchedState === "Karnataka";
  const matchedKaDistrict = districtParam
    ? findDistrictByName(districtParam)
    : null;
  if (districtParam && isKarnatakaScope && !matchedKaDistrict) {
    return NextResponse.json(
      {
        error: `Unknown district "${districtParam}". Choose one of the 31 Karnataka districts.`,
      },
      { status: 400 }
    );
  }
  const effectiveDistrict = matchedKaDistrict?.name ?? (districtParam || null);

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
  } else if (matchedKaDistrict) {
    origin = { lat: matchedKaDistrict.lat, lng: matchedKaDistrict.lng };
    originLabel = `${matchedKaDistrict.name} district`;
  } else if (matchedState) {
    const stateCenter = getCenterForOgdState(matchedState);
    if (stateCenter) origin = stateCenter;
    originLabel = matchedState;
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
  const partnerItems: ListedInstitutionItem[] = institutions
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
      state: "Karnataka",
      location: i.location,
      contactPhone: i.contactPhone,
      hours: i.hours,
      distanceKm: haversineKm(origin, i.location),
      verified: true,
      dataSource: "partner",
      locationPrecision: "source",
    }));

  const historicItems: ListedInstitutionItem[] = includeDirectory
    ? listOgdCentres({ category: categoryFilter }).map((row) => ({
        id: row.id,
        type: row.type,
        legalName: row.name,
        locality: row.city || row.district,
        address: formatOgdAddress(row),
        city: row.city || row.district,
        district: row.district,
        state: row.state,
        location:
          row.lat !== null && row.lng !== null
            ? { lat: row.lat, lng: row.lng }
            : null,
        contactPhone: formatOgdPhone(row),
        helpline: row.helpline || undefined,
        email: row.email || undefined,
        website: row.website || undefined,
        categoryLabel: row.category || undefined,
        hours: row.hours || undefined,
        distanceKm:
          row.lat !== null && row.lng !== null
            ? haversineKm(origin, { lat: row.lat, lng: row.lng })
            : null,
        verified: false,
        dataSource: "ogd_sep_2015",
        locationPrecision: row.locationPrecision,
      }))
    : [];

  const combined = [...partnerItems, ...historicItems].sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    } else if (a.distanceKm !== null) {
      return -1;
    } else if (b.distanceKm !== null) {
      return 1;
    }
    return a.legalName.localeCompare(b.legalName);
  });

  const scoped = combined.filter((i) => {
    if (matchedState && i.state.toLowerCase() !== matchedState.toLowerCase()) {
      return false;
    }
    if (
      effectiveDistrict &&
      i.district.toLowerCase() !== effectiveDistrict.toLowerCase()
    ) {
      return false;
    }
    if (
      qParam &&
      !`${i.legalName} ${i.city} ${i.district} ${i.address}`
        .toLowerCase()
        .includes(qParam)
    ) {
      return false;
    }
    return true;
  });

  const listed =
    maxDistanceKm !== undefined
      ? scoped.filter((i) => i.distanceKm !== null && i.distanceKm <= maxDistanceKm)
      : scoped;

  const districtCountsMap = new Map<
    string,
    { district: string; state: string; count: number; closestDistanceKm: number | null }
  >();
  for (const inst of listed) {
    const key = `${inst.state}::${inst.district}`;
    const existing = districtCountsMap.get(key);
    if (!existing) {
      districtCountsMap.set(key, {
        district: inst.district,
        state: inst.state,
        count: 1,
        closestDistanceKm: inst.distanceKm,
      });
    } else {
      existing.count += 1;
      if (
        inst.distanceKm !== null &&
        (existing.closestDistanceKm === null ||
          inst.distanceKm < existing.closestDistanceKm)
      ) {
        existing.closestDistanceKm = inst.distanceKm;
      }
    }
  }
  const districts = Array.from(districtCountsMap.values()).sort((a, b) => {
    if (a.closestDistanceKm !== null && b.closestDistanceKm !== null) {
      return a.closestDistanceKm - b.closestDistanceKm;
    }
    return a.district.localeCompare(b.district);
  });

  const fallbackPool = (scoped.length > 0 ? scoped : combined).filter(
    (i) => i.distanceKm !== null
  );
  const nearestOutsideRadius =
    listed.length === 0 && fallbackPool.length > 0
      ? {
          id: fallbackPool[0]!.id,
          legalName: fallbackPool[0]!.legalName,
          locality: fallbackPool[0]!.locality,
          city: fallbackPool[0]!.city,
          district: fallbackPool[0]!.district,
          state: fallbackPool[0]!.state,
          distanceKm: fallbackPool[0]!.distanceKm!,
        }
      : null;

  return NextResponse.json({
    ok: true,
    origin,
    originLabel,
    state: matchedState,
    district: effectiveDistrict,
    inKarnataka: isWithinKarnataka(origin),
    radiusKm: maxDistanceKm ?? null,
    category: categoryFilter ?? "all",
    totalVerifiedCentres: partnerItems.length,
    totalDirectoryCentres: combined.length,
    totalMatching: listed.length,
    states: includeDirectory ? OGD_STATES : [{ name: "Karnataka", count: partnerItems.length }],
    historicSourceMeta: includeDirectory ? OGD_SOURCE_META : null,
    districts,
    nearestOutsideRadius,
    institutions: listed,
  });
}
