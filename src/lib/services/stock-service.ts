import { getStore } from "../db";
import { BLOOD_GROUPS, MANDYA_CENTER, haversineKm } from "../domain/blood";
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
  includeUnverified?: boolean;
}): Promise<PublicStockResult[]> {
  const store = getStore();
  const [institutions, allStock] = await Promise.all([
    store.listInstitutions(),
    store.listAllStock(),
  ]);
  const { stockFreshnessHours } = getEscalationTimings();
  const origin = params.origin ?? MANDYA_CENTER;
  const now = new Date();

  const instMap = new Map(institutions.map((i) => [i.id, i]));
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

    const distanceKm = haversineKm(origin, inst.location);
    if (params.maxDistanceKm && distanceKm > params.maxDistanceKm) continue;

    for (const bg of groupsToCheck) {
      const entry = stockMap.get(`${inst.id}_${bg}`);
      const availableUnits = entry ? entry.availableUnits : null;
      const lastUpdatedAt = entry ? entry.lastUpdatedAt : null;

      results.push({
        institutionId: inst.id,
        institutionName: inst.legalName,
        type: inst.type,
        locality: inst.locality,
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

  // Sort: verified available first, then nearest distance
  const rank: Record<PublicStockResult["freshnessState"], number> = {
    available: 0,
    outdated: 1,
    unavailable: 2,
    unreported: 3,
    unverified: 4,
  };

  results.sort((a, b) => {
    if (rank[a.freshnessState] !== rank[b.freshnessState]) {
      return rank[a.freshnessState] - rank[b.freshnessState];
    }
    return a.distanceKm - b.distanceKm;
  });

  // Reference check to ensure instMap stays typed clean
  void instMap;
  return results;
}
