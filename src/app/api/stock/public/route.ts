import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import {
  OGD_SOURCE_META,
  findOgdStateByName,
  getCenterForOgdState,
} from "@/lib/db/ogd-directory";
import {
  MANDYA_CENTER,
  decodeBloodGroupParam,
  findDistrictByName,
  findPlaceByName,
  getNextExpandingRadius,
  isWithinKarnataka,
} from "@/lib/domain/blood";
import {
  countAvailableCompatibleDonors,
  queryPublicDonors,
  queryPublicStock,
  queryUnmappedDirectoryCentres,
  summarizeVerifiedCentresFromOrigin,
} from "@/lib/services/stock-service";
import type { BloodComponent } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const groupParam = searchParams.get("group");
  const localityParam = searchParams.get("locality")?.trim() ?? "";
  const stateParam = searchParams.get("state")?.trim() ?? "";
  const districtParam = searchParams.get("district")?.trim() ?? "";
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const maxKmParam = searchParams.get("maxKm") ?? searchParams.get("radius");
  const sortParam = searchParams.get("sort");
  const includeUnverified = searchParams.get("includeUnverified") === "true";
  const includeHistoricDirectory =
    searchParams.get("includeDirectory") !== "false";
  const limitParam = Number(searchParams.get("limit") ?? "80");
  const maxCentres = Number.isFinite(limitParam) && limitParam > 0
    ? Math.min(200, Math.floor(limitParam))
    : 80;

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

  const bloodGroup =
    groupParam &&
    groupParam.toLowerCase() !== "all groups" &&
    groupParam.toLowerCase() !== "all"
      ? decodeBloodGroupParam(groupParam)
      : null;

  let origin = MANDYA_CENTER;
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
  } else if (matchedKaDistrict) {
    origin = { lat: matchedKaDistrict.lat, lng: matchedKaDistrict.lng };
  } else if (matchedState) {
    const stateCenter = getCenterForOgdState(matchedState);
    if (stateCenter) origin = stateCenter;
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

  const componentParam = (searchParams.get("component") ?? "").trim() as BloodComponent | "";
  const ignoreDistrictForRadius = searchParams.get("crossDistrict") === "true";

  const [user, results, summary, availableDonorCount, publicDonors] = await Promise.all([
    getSessionUser(),
    queryPublicStock({
      bloodGroup,
      origin,
      maxDistanceKm,
      state: matchedState,
      district: ignoreDistrictForRadius ? null : effectiveDistrict,
      includeUnverified,
      includeHistoricDirectory,
      sortBy,
      maxCentres,
    }),
    summarizeVerifiedCentresFromOrigin(
      origin,
      maxDistanceKm,
      ignoreDistrictForRadius ? null : effectiveDistrict,
      {
        stateFilter: matchedState,
        includeHistoricDirectory,
      }
    ),
    countAvailableCompatibleDonors({
      origin,
      maxDistanceKm,
      bloodGroup,
    }),
    queryPublicDonors({
      origin,
      maxDistanceKm,
      bloodGroup,
      component: componentParam || null,
    }),
  ]);

  // Strictly exclude the signed-in user's own account from donor search results
  const visiblePublicDonors = user
    ? await queryPublicDonors({
        origin,
        maxDistanceKm,
        bloodGroup,
        component: componentParam || null,
        excludeUid: user.uid,
      })
    : publicDonors;

  const unmapped =
    includeHistoricDirectory && (matchedState || effectiveDistrict)
      ? queryUnmappedDirectoryCentres({
          state: matchedState,
          district: effectiveDistrict,
          limit: 60,
        })
      : { total: 0, items: [] };

  const centresReturned = new Set(results.map((r) => r.institutionId)).size;

  return NextResponse.json({
    ok: true,
    origin,
    inKarnataka: isWithinKarnataka(origin),
    state: matchedState,
    district: effectiveDistrict,
    bloodGroup: bloodGroup ?? "ALL",
    radiusKm: maxDistanceKm ?? null,
    nextStepRadiusKm:
      maxDistanceKm !== undefined ? getNextExpandingRadius(maxDistanceKm) : null,
    sort: sortBy,
    queriedAt: new Date().toISOString(),
    centresInRange: summary.centresInRangeTotal,
    centresReturned,
    totalVerifiedCentres: summary.totalVerifiedCentres,
    totalDirectoryCentres: summary.totalDirectoryCentres,
    nearestOutsideRadius:
      summary.centresInRangeTotal === 0 ? summary.nearestCentre : null,
    nextOutsideRadius: summary.nextOutsideCentre,
    districtBreakdown: summary.districtBreakdown,
    stateBreakdown: summary.stateBreakdown,
    historicSourceMeta: includeHistoricDirectory ? OGD_SOURCE_META : null,
    unmappedCount: unmapped.total,
    unmappedCentres: unmapped.items,
    donorSummary: {
      availableCount: visiblePublicDonors.filter((d) => d.availabilityState === "available_now").length,
      totalOptedInCount: visiblePublicDonors.length,
      legacyFreshCount: availableDonorCount,
      bloodGroupChecked: bloodGroup ?? "ALL",
      componentChecked: componentParam || "ALL",
      radiusKm: maxDistanceKm ?? null,
    },
    donors: visiblePublicDonors,
    results,
  });
}
