import crypto from "crypto";
import { getStore } from "../db";
import {
  OGD_SOURCE_META,
  formatOgdAddress,
  formatOgdPhone,
  listOgdCentres,
  type OgdBloodBankEntry,
} from "../db/ogd-directory";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  findDistrictByName,
  haversineKm,
  isComponentCompatible,
  isRbcCompatible,
  resolveDistrictForPlace,
} from "../domain/blood";
import { isAvailabilityFresh, isIntervalEligible } from "../domain/matching";
import { getBackendMode, getEscalationTimings, getSessionSecret } from "../env";
import type {
  BloodComponent,
  BloodGroup,
  GeoPoint,
  PublicDonorResult,
  PublicStockResult,
} from "../types";

export interface UnmappedDirectoryCentre {
  institutionId: string;
  institutionName: string;
  type: "hospital" | "blood_bank";
  state: string;
  district: string;
  city: string;
  address: string;
  pincode?: string;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  dataSource: "ogd_sep_2015";
  locationPrecision: "none";
}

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
  state?: string | null;
  district?: string | null;
  includeUnverified?: boolean;
  includeHistoricDirectory?: boolean;
  sortBy?: "freshness" | "distance";
  maxCentres?: number;
}): Promise<PublicStockResult[]> {
  const store = getStore();
  const [institutions, allStock] = await Promise.all([
    store.listInstitutions(),
    store.listAllStock(),
  ]);
  const { stockFreshnessHours } = getEscalationTimings();
  const isDemo = getBackendMode() === "demo";
  const origin = params.origin ?? MANDYA_CENTER;
  const now = new Date();
  const targetState = params.state?.trim() || null;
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

    // Partner/demo pilot records are all in Karnataka
    const instState = "Karnataka";
    if (targetState && instState.toLowerCase() !== targetState.toLowerCase()) {
      continue;
    }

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
        state: instState,
        address: inst.address,
        contactPhone: inst.contactPhone,
        hours: inst.hours,
        location: inst.location,
        distanceKm,
        verified,
        dataSource: isDemo ? "demo" : "partner",
        locationPrecision: "source",
        bloodGroup: bg,
        availableUnits,
        reservedUnits: entry?.reservedUnits ?? 0,
        issuedUnits: entry?.issuedUnits ?? 0,
        componentStocks: entry?.componentStocks ?? null,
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

  // Merge historic Open Government Data India directory records (Sep 2015) with valid coordinates.
  // Stock is ALWAYS `null` / `unreported` — never invented.
  if (params.includeHistoricDirectory) {
    const ogdRows = listOgdCentres({
      state: targetState,
      district: targetDistrict,
      requireCoordinates: true,
    });
    for (const row of ogdRows) {
      const loc = { lat: row.lat!, lng: row.lng! };
      const distanceKm = haversineKm(origin, loc);
      if (params.maxDistanceKm !== undefined && distanceKm > params.maxDistanceKm) {
        continue;
      }
      const bg: BloodGroup = params.bloodGroup ?? "O+";
      results.push({
        institutionId: row.id,
        institutionName: row.name,
        type: row.type,
        locality: row.city || row.district,
        city: row.city || row.district,
        district: row.district,
        state: row.state,
        address: formatOgdAddress(row),
        pincode: row.pincode || undefined,
        contactPhone: formatOgdPhone(row),
        helpline: row.helpline || undefined,
        email: row.email || undefined,
        website: row.website || undefined,
        categoryLabel: row.category || undefined,
        hours: row.hours || undefined,
        location: loc,
        distanceKm,
        verified: false,
        dataSource: "ogd_sep_2015",
        locationPrecision: row.locationPrecision,
        allGroupsSummary: !params.bloodGroup,
        bloodGroup: bg,
        availableUnits: null,
        reservedUnits: 0,
        issuedUnits: 0,
        lastUpdatedAt: null,
        freshnessState: "unreported",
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

  if (params.maxCentres && params.maxCentres > 0) {
    const allowedIds = new Set<string>();
    const capped: PublicStockResult[] = [];
    for (const r of results) {
      if (!allowedIds.has(r.institutionId)) {
        if (allowedIds.size >= params.maxCentres) continue;
        allowedIds.add(r.institutionId);
      }
      capped.push(r);
    }
    return capped;
  }

  return results;
}

export function queryUnmappedDirectoryCentres(params: {
  state?: string | null;
  district?: string | null;
  category?: "blood_bank" | "hospital" | null;
  limit?: number;
}): { total: number; items: UnmappedDirectoryCentre[] } {
  const unmapped: OgdBloodBankEntry[] = listOgdCentres({
    state: params.state ?? null,
    district: params.district ?? null,
    category: params.category ?? null,
  }).filter((c) => c.locationPrecision === "none");

  const limit = params.limit ?? 50;
  return {
    total: unmapped.length,
    items: unmapped.slice(0, limit).map((row) => ({
      institutionId: row.id,
      institutionName: row.name,
      type: row.type,
      state: row.state,
      district: row.district,
      city: row.city || row.district,
      address: formatOgdAddress(row),
      pincode: row.pincode || undefined,
      contactPhone: formatOgdPhone(row),
      helpline: row.helpline || undefined,
      email: row.email || undefined,
      website: row.website || undefined,
      categoryLabel: row.category || undefined,
      hours: row.hours || undefined,
      dataSource: "ogd_sep_2015",
      locationPrecision: "none",
    })),
  };
}

export interface DistrictSummaryEntry {
  district: string;
  state?: string;
  centresInRange: number;
  totalVerified: number;
  closestDistanceKm: number;
}

export interface StateSummaryEntry {
  state: string;
  totalListed: number;
  mappedInRange: number;
  closestDistanceKm: number | null;
}

export async function summarizeVerifiedCentresFromOrigin(
  origin: GeoPoint,
  maxDistanceKm?: number,
  districtFilter?: string | null,
  options?: {
    stateFilter?: string | null;
    includeHistoricDirectory?: boolean;
  }
): Promise<{
  totalVerifiedCentres: number;
  totalDirectoryCentres: number;
  centresInRangeTotal: number;
  nearestCentre: { institutionId: string; institutionName: string; distanceKm: number; locality: string; district: string; state: string } | null;
  nextOutsideCentre: { institutionId: string; institutionName: string; distanceKm: number; locality: string; district: string; state: string } | null;
  districtBreakdown: DistrictSummaryEntry[];
  stateBreakdown: StateSummaryEntry[];
  historicSourceMeta?: typeof OGD_SOURCE_META;
}> {
  const institutions = await getStore().listInstitutions();
  const stateFilterNorm = options?.stateFilter?.trim().toLowerCase() || null;
  const normalizedFilter = districtFilter
    ? (findDistrictByName(districtFilter)?.name ?? districtFilter.trim()).toLowerCase()
    : null;

  const partnerRows = institutions
    .filter((i) => i.verificationStatus === "verified")
    .map((inst) => ({
      institutionId: inst.id,
      institutionName: inst.legalName,
      distanceKm: haversineKm(origin, inst.location),
      locality: inst.locality,
      district: resolveDistrictForPlace(inst.city, inst.locality),
      state: "Karnataka",
      isPartner: true,
    }));

  const mappedHistoricRows = options?.includeHistoricDirectory
    ? listOgdCentres({ requireCoordinates: true }).map((row) => ({
        institutionId: row.id,
        institutionName: row.name,
        distanceKm: haversineKm(origin, { lat: row.lat!, lng: row.lng! }),
        locality: row.city || row.district,
        district: row.district,
        state: row.state,
        isPartner: false,
      }))
    : [];

  const allMapped = [...partnerRows, ...mappedHistoricRows].sort(
    (a, b) => a.distanceKm - b.distanceKm
  );

  // Scoped pool for district breakdown (defaults to active state, or Karnataka if all states)
  const breakdownStateNorm = stateFilterNorm;
  const scopedForDistricts = breakdownStateNorm
    ? allMapped.filter((c) => c.state.toLowerCase() === breakdownStateNorm)
    : options?.includeHistoricDirectory
      ? allMapped.filter((c) => c.state === "Karnataka")
      : allMapped;

  const byDistrict = new Map<string, DistrictSummaryEntry>();
  for (const c of scopedForDistricts) {
    const inRange = maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    const existing = byDistrict.get(c.district);
    if (!existing) {
      byDistrict.set(c.district, {
        district: c.district,
        state: c.state,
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

  const byState = new Map<string, StateSummaryEntry>();
  if (options?.includeHistoricDirectory) {
    for (const c of listOgdCentres()) {
      const existing = byState.get(c.state);
      if (!existing) {
        byState.set(c.state, {
          state: c.state,
          totalListed: 1,
          mappedInRange: 0,
          closestDistanceKm: null,
        });
      } else {
        existing.totalListed += 1;
      }
    }
  }
  for (const c of allMapped) {
    const inRange = maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    const existing = byState.get(c.state);
    if (!existing) {
      byState.set(c.state, {
        state: c.state,
        totalListed: c.isPartner ? 1 : 0,
        mappedInRange: inRange ? 1 : 0,
        closestDistanceKm: c.distanceKm,
      });
    } else {
      if (c.isPartner) existing.totalListed += 1;
      if (inRange) existing.mappedInRange += 1;
      if (existing.closestDistanceKm === null || c.distanceKm < existing.closestDistanceKm) {
        existing.closestDistanceKm = c.distanceKm;
      }
    }
  }
  const stateBreakdown = Array.from(byState.values()).sort((a, b) =>
    a.state.localeCompare(b.state)
  );

  const centresInRangeTotal = allMapped.filter((c) => {
    const matchesState = !stateFilterNorm || c.state.toLowerCase() === stateFilterNorm;
    const matchesDistrict = !normalizedFilter || c.district.toLowerCase() === normalizedFilter;
    const withinRadius = maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    return matchesState && matchesDistrict && withinRadius;
  }).length;

  const nearestPool = stateFilterNorm
    ? allMapped.filter((c) => c.state.toLowerCase() === stateFilterNorm)
    : allMapped;

  // Next centre strictly outside the current radius (or outside the active state/district filter)
  const nextOutsideCentre = allMapped.find((c) => {
    const matchesState = !stateFilterNorm || c.state.toLowerCase() === stateFilterNorm;
    const matchesDistrict =
      !normalizedFilter || c.district.toLowerCase() === normalizedFilter;
    const withinRadius =
      maxDistanceKm === undefined || c.distanceKm <= maxDistanceKm;
    return !(matchesState && matchesDistrict && withinRadius);
  }) ?? null;

  return {
    totalVerifiedCentres: partnerRows.length,
    totalDirectoryCentres:
      partnerRows.length + (options?.includeHistoricDirectory ? OGD_SOURCE_META.retainedCount : 0),
    centresInRangeTotal,
    nearestCentre: nearestPool[0] ?? allMapped[0] ?? null,
    nextOutsideCentre,
    districtBreakdown,
    stateBreakdown,
    historicSourceMeta: options?.includeHistoricDirectory ? OGD_SOURCE_META : undefined,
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

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function fuzzPublicDonorLocation(actual: GeoPoint, donorUid: string): GeoPoint {
  const digest = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`public_donor_fuzz:${donorUid}`)
    .digest();
  const angleRad = ((digest[0]! / 255) * 360 * Math.PI) / 180;
  const distKm = 0.35 + (digest[1]! / 255) * 0.4; // 350–750 m privacy offset
  const latOffset = (distKm / 111.32) * Math.cos(angleRad);
  const lngOffset =
    (distKm / (111.32 * Math.max(0.2, Math.cos((actual.lat * Math.PI) / 180)))) *
    Math.sin(angleRad);
  return {
    lat: Number((actual.lat + latOffset).toFixed(4)),
    lng: Number((actual.lng + lngOffset).toFixed(4)),
  };
}

function toFirstNameLastInitial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Donor";
  if (parts.length === 1) return parts[0]!;
  return `${parts[0]!} ${parts[parts.length - 1]!.charAt(0).toUpperCase()}.`;
}

/**
 * Privacy-safe public donor discovery for Find Blood (real DB records only).
 * - Never exposes raw phone numbers, emails, UIDs, or exact residential coordinates.
 * - Does NOT restrict by district boundary when a donor is physically inside `maxDistanceKm`.
 * - Weekly reconfirmation rule: >7 days without confirmation -> "confirmation_required".
 */
export async function queryPublicDonors(params: {
  origin: GeoPoint;
  maxDistanceKm?: number;
  bloodGroup?: BloodGroup | null;
  component?: BloodComponent | null;
  excludeUid?: string | null;
  includeUnavailable?: boolean;
  now?: Date;
}): Promise<PublicDonorResult[]> {
  const donors = await getStore().listDonorProfiles();
  const now = params.now ?? new Date();
  const isDemo = getBackendMode() === "demo";
  const output: PublicDonorResult[] = [];

  for (const donor of donors) {
    // Exclude logged-in user's own account from donor search results
    if (params.excludeUid && donor.uid === params.excludeUid) continue;
    // Only show donors who explicitly opted into discovery
    if (!donor.locationConsent || !donor.notificationOptIn) continue;

    // Exclude temporarily deferred donors from active matching
    if (donor.screeningStatus === "possible_temporary_deferral") continue;

    const distanceKm = haversineKm(params.origin, donor.location);
    if (params.maxDistanceKm !== undefined && distanceKm > params.maxDistanceKm) {
      continue;
    }

    if (params.bloodGroup) {
      const compat = params.component
        ? isComponentCompatible(donor.bloodGroup, params.bloodGroup, params.component) ||
          donor.bloodGroup === params.bloodGroup
        : isRbcCompatible(donor.bloodGroup, params.bloodGroup);
      if (!compat) continue;
    }

    const intervalOk = isIntervalEligible(donor, now);
    const confirmedMs = donor.availabilityConfirmedAt
      ? new Date(donor.availabilityConfirmedAt).getTime()
      : 0;
    const within7Days =
      Number.isFinite(confirmedMs) &&
      confirmedMs > 0 &&
      now.getTime() - confirmedMs < SEVEN_DAYS_MS;

    let availabilityState: PublicDonorResult["availabilityState"];
    if (!donor.available || donor.pausedByDonor || !intervalOk) {
      availabilityState = "unavailable";
    } else if (within7Days && donor.screeningStatus === "basic_criteria_satisfied") {
      availabilityState = "available_now";
    } else {
      availabilityState = "confirmation_required";
    }

    // Immediately hide donors who toggled availability OFF from search results
    if (availabilityState === "unavailable" && !params.includeUnavailable) continue;

    const publicId = crypto
      .createHmac("sha256", getSessionSecret())
      .update(`public_donor_id:${donor.uid}`)
      .digest("hex")
      .slice(0, 12);

    output.push({
      id: publicId,
      displayName: toFirstNameLastInitial(donor.name),
      bloodGroup: donor.bloodGroup,
      locality: donor.locality || donor.city,
      approxLocation: fuzzPublicDonorLocation(donor.location, donor.uid),
      distanceKm: Number(distanceKm.toFixed(1)),
      availabilityState,
      lastConfirmedAt: donor.availabilityConfirmedAt ?? null,
      donationPreference: donor.lastDonationType
        ? donor.lastDonationType.replace(/_/g, " ")
        : "Voluntary donor (hospital confirms component)",
      lastDonationDate: donor.lastDonationDate ?? null,
      isDemoData: isDemo,
    });
  }

  return output.sort((a, b) => a.distanceKm - b.distanceKm);
}
