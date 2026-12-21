import { getStore } from "../db";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  findDistrictByName,
  haversineKm,
  isRbcCompatible,
  resolveDistrictForPlace,
} from "../domain/blood";
import { isAvailabilityFresh, isIntervalEligible } from "../domain/matching";
import { getEscalationTimings } from "../env";
import type { BloodGroup, GeoPoint, PublicStockResult } from "../types";

export function classifyStockFreshness(params: {
  verified: boolean;
  availableUnits: number | null;
  lastUpdatedAt: string | null;
  freshnessHours: number;
  now?: Date;
}): PublicStockResult["freshnessState"] {
  if (!params.verified) return "unverified";
  if (params.availableUnits === null || !params.lastUpdatedAt) return "unreported";
  const now = params.now ?? new Date();
  const ageHrs =
    (now.getTime() - new Date(params.lastUpdatedAt).getTime()) /
    (1000 * 60 * 60);
  if (ageHrs > params.freshnessHours) return "outdated";
  if (params.availableUnits === 0) return "unavailable";
  return "available";
}

export async function queryPublicStock(params: {
  bloodGroup?: BloodGroup | null;
  origin?: GeoPoint;
  maxDistanceKm?: number;
  district?: string | null;
  includeUnverified?: boolean;
  sortBy?: "freshness" | "distance";
}): Promise<PublicStockResult[]> {
  const store = getStore();
  const [institutions, allStock] = await Promise.all([
    store.listInstitutions(),
    store.listAllStock(),
  ]);
  const { stockFreshnessHours } = getEscalationTimings();
  const origin = params.origin ?? MANDYA_CENTER;
  const now = new Date();
  const targetDistrict = params.district
    ? findDistrictByName(params.district)?.name ?? params.district.trim()
    : null;

  const stockMap = new Map(
    allStock.map((s) => [`${s.institutionId}_${s.bloodGroup}`, s])
  );

  const results: PublicStockResult[] = [];
  const groupsToCheck = params.bloodGroup ? [params.bloodGroup] : BLOOD_GROUPS;

  for (const inst of institutions) {
    if (inst.verificationStatus === "suspended" || inst.verificationStatus === "rejected") {
      continue;
    }
    const verified = inst.verificationStatus === "verified";
    if (!verified && !params.includeUnverified) continue;

    const district = resolveDistrictForPlace(inst.city, inst.locality);
    if (
      targetDistrict &&
      district.toLowerCase() !== targetDistrict.toLowerCase()
    ) {
      continue;
    }

    const distanceKm = haversineKm(origin, inst.location);
    if (params.maxDistanceKm !== undefined && distanceKm > params.maxDistanceKm) {
      continue;
    }

    for (const bg of groupsToCheck) {
      const entry = stockMap.get(`${inst.id}_${bg}`);
      const availableUnits = entry ? entry.availableUnits : null;
      const lastUpdatedAt = entry ? entry.lastUpdatedAt : null;

      results.push({
        institutionId: inst.id,
        institutionName: inst.legalName,
        type: inst.type,
        locality: inst.locality,
        city: inst.city,
        district,
        address: inst.address,
        contactPhone: inst.contactPhone,
        hours: inst.hours,
        location: inst.location,
        distanceKm,
        verified,
        bloodGroup: bg,
        availableUnits,
        reservedUnits: entry?.reservedUnits ?? 0,
        issuedUnits: entry?.issuedUnits ?? 0,
        lastUpdatedAt,
        freshnessState: classifyStockFreshness({
          verified,
          availableUnits,
          lastUpdatedAt,
          freshnessHours: stockFreshnessHours,
          now,
        }),
      });
    }
  }

  const rank: Record<PublicStockResult["freshnessState"], number> = {
    available: 0,
    outdated: 1,
    unavailable: 2,
    unreported: 3,
    unverified: 4,
  };

  if (params.sortBy === "distance") {
    results.sort((a, b) => {
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      const nameCmp = a.institutionName.localeCompare(b.institutionName);
      if (nameCmp !== 0) return nameCmp;
      return BLOOD_GROUPS.indexOf(a.bloodGroup) - BLOOD_GROUPS.indexOf(b.bloodGroup);
    });
  } else {
    // Default: verified available first, then nearest distance
    results.sort((a, b) => {
      if (rank[a.freshnessState] !== rank[b.freshnessState]) {
        return rank[a.freshnessState] - rank[b.freshnessState];
      }
      return a.distanceKm - b.distanceKm;
    });
  }

  return results;
}

export interface DistrictSummaryEntry {
  district: string;
  centresInRange: number;
  totalVerified: number;
  closestDistanceKm: number;
}

export async function summarizeVerifiedCentresFromOrigin(
  origin: GeoPoint,
  maxDistanceKm?: number,
  districtFilter?: string | null
): Promise<{
  totalVerifiedCentres: number;
  nearestCentre: { institutionId: string; institutionName: string; distanceKm: number; locality: string; district: string } | null;
  nextOutsideCentre: { institutionId: string; institutionName: string; distanceKm: number; locality: string; district: string } | null;
  districtBreakdown: DistrictSummaryEntry[];
}> {
  const institutions = await getStore().listInstitutions();
  const normalizedFilter = districtFilter
    ? (findDistrictByName(districtFilter)?.name ?? districtFilter.trim()).toLowerCase()
    : null;

  const verified = institutions
    .filter((i) => i.verificationStatus === "verified")
    .map((inst) => ({
      institutionId: inst.id,
      institutionName: inst.legalName,
      distanceKm: haversineKm(origin, inst.location),
      locality: inst.locality,
      district: resolveDistrictForPlace(inst.city, inst.locality),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (verified.length === 0) {
    return {
      totalVerifiedCentres: 0,
      nearestCentre: null,
      nextOutsideCentre: null,
      districtBreakdown: [],
    };
  }

  const byDistrict = new Map<string, DistrictSummaryEntry>();
  for (const c of verified) {
    const inRange = maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    const existing = byDistrict.get(c.district);
    if (!existing) {
      byDistrict.set(c.district, {
        district: c.district,
        centresInRange: inRange ? 1 : 0,
        totalVerified: 1,
        closestDistanceKm: c.distanceKm,
      });
    } else {
      existing.totalVerified += 1;
      if (inRange) existing.centresInRange += 1;
      if (c.distanceKm < existing.closestDistanceKm) {
        existing.closestDistanceKm = c.distanceKm;
      }
    }
  }
  const districtBreakdown = Array.from(byDistrict.values()).sort(
    (a, b) => a.closestDistanceKm - b.closestDistanceKm
  );

  // Next centre strictly outside the current radius (or outside the active district filter)
  const nextOutsideCentre = verified.find((c) => {
    const matchesDistrict =
      !normalizedFilter || c.district.toLowerCase() === normalizedFilter;
    const withinRadius =
      maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    return !(matchesDistrict && withinRadius);
  }) ?? null;

  return {
    totalVerifiedCentres: verified.length,
    nearestCentre: verified[0] ?? null,
    nextOutsideCentre,
    districtBreakdown,
  };
}

/**
 * Privacy-preserving aggregate count of recently confirmed voluntary donors.
 * Returns only an integer count — never names, contacts, or coordinates.
 */
export async function countAvailableCompatibleDonors(params: {
  origin: GeoPoint;
  maxDistanceKm?: number;
  bloodGroup?: BloodGroup | null;
  now?: Date;
}): Promise<number> {
  const donors = await getStore().listDonorProfiles();
  const now = params.now ?? new Date();
  let count = 0;
  for (const donor of donors) {
    if (!donor.locationConsent || !donor.notificationOptIn) continue;
    if (donor.screeningStatus === "possible_temporary_deferral") continue;
    if (!isIntervalEligible(donor, now)) continue;
    if (!isAvailabilityFresh(donor, now)) continue;
    if (
      params.bloodGroup &&
      !isRbcCompatible(donor.bloodGroup, params.bloodGroup)
    ) {
      continue;
    }
    if (params.maxDistanceKm !== undefined) {
      const dist = haversineKm(params.origin, donor.location);
      if (dist > params.maxDistanceKm) continue;
    }
    count += 1;
  }
  return count;
}
