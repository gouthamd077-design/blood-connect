import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { decodeBloodGroupParam, haversineKm, isComponentCompatible } from "@/lib/domain/blood";
import { isAvailabilityFresh, isIntervalEligible } from "@/lib/domain/matching";
import { getBackendMode, getSessionSecret } from "@/lib/env";
import { queryPublicStock } from "@/lib/services/stock-service";
import type { BloodComponent, GeoPoint } from "@/lib/types";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Deterministic privacy-preserving map coordinate offset (~0.35–0.75 km).
 * Protects donors' exact residential addresses while keeping marker placement
 * stable across refreshes for a given verified request.
 */
function fuzzDonorLocation(
  actual: GeoPoint,
  requestId: string,
  donorUid: string
): GeoPoint {
  const digest = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`fuzz:${requestId}:${donorUid}`)
    .digest();
  const angleRad = ((digest[0]! / 255) * 360 * Math.PI) / 180;
  const distKm = 0.35 + (digest[1]! / 255) * 0.4; // 350m–750m offset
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

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const radiusRaw = Number(searchParams.get("radius") ?? "");
  const bloodGroupRaw = searchParams.get("group");
  const decodedGroupFilter =
    bloodGroupRaw && bloodGroupRaw.trim().toUpperCase() !== "ALL"
      ? decodeBloodGroupParam(bloodGroupRaw)
      : null;
  const componentParam = (searchParams.get("component") ?? "").trim() as BloodComponent | "";
  const availableOnly = searchParams.get("availableOnly") === "true";
  const acceptedOnly = searchParams.get("acceptedOnly") === "true";
  const verifiedOnly = searchParams.get("verifiedOnly") === "true";

  const store = getStore();
  const bloodReq = await store.getBloodRequest(id);
  if (!bloodReq) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  // Strictly restrict individual donor markers to authorized users on this request
  const isOwner = bloodReq.requesterUid === user.uid;
  const isAdmin = user.role === "admin";
  let isVerifiedInstitution = false;
  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    isVerifiedInstitution = Boolean(inst && inst.verificationStatus === "verified");
  }

  if (!isOwner && !isAdmin && !isVerifiedInstitution) {
    return NextResponse.json(
      {
        error:
          "Individual donor locations are visible only to authorized requesters, verified hospitals, and administrators on hospital-verified requests.",
      },
      { status: 403 }
    );
  }

  const isVerifiedRequest =
    bloodReq.status === "matching" ||
    bloodReq.status === "in_progress" ||
    bloodReq.status === "fulfilled";

  const radiusKm =
    Number.isFinite(radiusRaw) && radiusRaw > 0
      ? Math.min(100, Math.max(1, radiusRaw))
      : bloodReq.currentRadiusKm || 5;

  const isClosed =
    bloodReq.status === "fulfilled" ||
    bloodReq.status === "cancelled" ||
    bloodReq.status === "rejected" ||
    bloodReq.status === "expired";

  const [allDonors, allResponses, allDonations, nearbyCentres] = await Promise.all([
    store.listDonorProfiles(),
    store.listResponsesForRequest(bloodReq.id),
    store.listDonationRecords(),
    queryPublicStock({
      bloodGroup: bloodReq.bloodGroupUnknown ? null : bloodReq.bloodGroup,
      origin: bloodReq.location,
      maxDistanceKm: Math.max(25, radiusKm),
      includeHistoricDirectory: true,
      sortBy: "distance",
      maxCentres: 30,
    }),
  ]);

  const responseByDonor = new Map(allResponses.map((r) => [r.donorUid, r]));
  const verifiedCountByDonor = new Map<string, number>();
  for (const d of allDonations) {
    if (d.status === "verified") {
      verifiedCountByDonor.set(
        d.donorUid,
        (verifiedCountByDonor.get(d.donorUid) ?? 0) + 1
      );
    }
  }

  const now = new Date();
  const effectiveComponent: BloodComponent =
    componentParam || bloodReq.bloodComponent || "whole_blood";
  const targetGroup =
    decodedGroupFilter ??
    (bloodReq.bloodGroupUnknown ? null : bloodReq.bloodGroup);

  let totalAvailableInRadius = 0;
  let matchingCount = 0;

  const donors = [];
  if (isVerifiedRequest) {
    for (const donor of allDonors) {
      // Never expose donors without explicit location consent
      if (!donor.locationConsent) continue;
      // Never expose deferred / unscreened / interval-blocked donors
      const passedCriteria = donor.screeningStatus === "basic_criteria_satisfied";
      const intervalOk = isIntervalEligible(donor, now);
      const isFresh = isAvailabilityFresh(donor, now);
      const confirmedAtMs = donor.availabilityConfirmedAt
        ? new Date(donor.availabilityConfirmedAt).getTime()
        : 0;
      const withinWeekly =
        Boolean(confirmedAtMs) && now.getTime() - confirmedAtMs <= SEVEN_DAYS_MS;

      const resp = responseByDonor.get(donor.uid);
      const responseStatus = resp?.status ?? "none";
      const isAcceptedOrTravelling =
        responseStatus === "accepted" || responseStatus === "on_the_way";

      // Distance calculated server-side from exact hospital center
      const distanceKm = haversineKm(bloodReq.location, donor.location);
      if (distanceKm > radiusKm && !isAcceptedOrTravelling) continue;

      const isCurrentlyAvailable =
        passedCriteria && intervalOk && (isFresh || withinWeekly) && donor.available && !donor.pausedByDonor;

      if (!isCurrentlyAvailable && !isAcceptedOrTravelling) continue;

      // Compatible check uses component-aware compatibility rules
      const isCompatible = targetGroup
        ? isComponentCompatible(donor.bloodGroup, targetGroup, effectiveComponent)
        : true;

      if (isCurrentlyAvailable) totalAvailableInRadius += 1;
      if (isCompatible && isCurrentlyAvailable) matchingCount += 1;

      if (availableOnly && !isCurrentlyAvailable) continue;
      if (acceptedOnly && !isAcceptedOrTravelling) continue;
      if (decodedGroupFilter && donor.bloodGroup !== decodedGroupFilter) {
        continue;
      }
      if (!decodedGroupFilter && !isCompatible && !isAcceptedOrTravelling) continue;

      const contactVerified = Boolean(donor.phone && donor.phone.trim().length >= 7);
      if (verifiedOnly && !contactVerified) continue;

      // Consent rule: ONLY reveal phone/email when donor explicitly accepted + consented + request open
      const canCall =
        !isClosed &&
        isAcceptedOrTravelling &&
        Boolean(resp?.consentToShareContact) &&
        Boolean(donor.phone);

      // Privacy-protected approximate marker position (HMAC-offset, never raw home GPS!)
      const approxLocation = fuzzDonorLocation(donor.location, bloodReq.id, donor.uid);
      const markerState: "available" | "accepted" | "on_the_way" =
        responseStatus === "on_the_way"
          ? "on_the_way"
          : responseStatus === "accepted"
            ? "accepted"
            : "available";

      donors.push({
        donorId: crypto
          .createHmac("sha256", getSessionSecret())
          .update(`pubid:${bloodReq.id}:${donor.uid}`)
          .digest("hex")
          .slice(0, 12),
        // Only send real donorUid to invite/respond endpoints on server-authorized request view
        donorUid: donor.uid,
        displayName: toFirstNameLastInitial(donor.name),
        photoUrl: donor.photoUrl ?? null,
        bloodGroup: donor.bloodGroup,
        distanceKm,
        locality: donor.locality || donor.city,
        approxLocation,
        markerState,
        availabilityStatus: isCurrentlyAvailable
          ? "Available to Donate"
          : isAcceptedOrTravelling
            ? markerState === "on_the_way"
              ? "Travelling to hospital"
              : "Accepted request"
            : "Unavailable",
        lastConfirmedAt: donor.availabilityConfirmedAt ?? null,
        contactVerified,
        verifiedDonationCount: verifiedCountByDonor.get(donor.uid) ?? 0,
        preferredRadiusKm: 25,
        responseStatus,
        compatible: isCompatible,
        canCall,
        sharedPhone: canCall ? donor.phone : null,
        sharedEmail: canCall ? donor.email : null,
      });
    }
  }

  donors.sort((a, b) => a.distanceKm - b.distanceKm);

  // Deduplicate centres (keep 1 entry per hospital/blood bank for map pins)
  const centreMap = new Map<string, typeof nearbyCentres[number]>();
  for (const c of nearbyCentres) {
    if (!centreMap.has(c.institutionId)) {
      centreMap.set(c.institutionId, c);
    }
  }

  return NextResponse.json({
    ok: true,
    isDemoMode: getBackendMode() === "demo",
    isVerifiedRequest,
    requestId: bloodReq.id,
    hospital: {
      name: bloodReq.hospitalName,
      locality: bloodReq.locality,
      location: bloodReq.location,
      bloodGroup: bloodReq.bloodGroupUnknown ? "TBD" : bloodReq.bloodGroup,
      bloodComponent: bloodReq.bloodComponent ?? "whole_blood",
      unitsRequested: bloodReq.unitsRequested,
      status: bloodReq.status,
    },
    radiusKm,
    updatedAt: now.toISOString(),
    counts: {
      availableDonors: totalAvailableInRadius,
      matchingDonors: matchingCount,
      donorsNotified: allResponses.length,
      donorsAccepted: allResponses.filter(
        (r) => r.status === "accepted" || r.status === "on_the_way"
      ).length,
      donorsOnTheWay: allResponses.filter((r) => r.status === "on_the_way").length,
    },
    donors,
    centres: Array.from(centreMap.values()).map((c) => ({
      id: c.institutionId,
      name: c.institutionName,
      type: c.type,
      district: c.district ?? "",
      address: c.address,
      phone: c.contactPhone,
      distanceKm: c.distanceKm,
      location: c.location,
      availableUnits: c.availableUnits,
      freshnessState: c.freshnessState,
      dataSource: c.dataSource ?? "partner",
      locationPrecision: c.locationPrecision ?? "source",
    })),
  });
}
