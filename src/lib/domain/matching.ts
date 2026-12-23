import type { BloodRequest, DonorProfile, DonorResponse } from "../types";
import { haversineKm, isComponentCompatible } from "./blood";
import { getEscalationTimings } from "../env";

export const PILOT_AVAILABILITY_TTL_HOURS = 24;
export const PILOT_WHOLE_BLOOD_INTERVAL_DAYS = 90;

export function isAvailabilityFresh(
  donor: DonorProfile,
  now: Date = new Date()
): boolean {
  if (!donor.available || donor.pausedByDonor) return false;
  if (!donor.availabilityExpiresAt) return false;
  const exp = new Date(donor.availabilityExpiresAt).getTime();
  return !Number.isNaN(exp) && exp > now.getTime();
}

export function isIntervalEligible(
  donor: DonorProfile,
  now: Date = new Date()
): boolean {
  if (!donor.lastDonationDate) return true;
  const last = new Date(donor.lastDonationDate).getTime();
  if (Number.isNaN(last)) return true;
  const days = (now.getTime() - last) / (1000 * 60 * 60 * 24);
  const minDays =
    donor.lastDonationType === "platelets"
      ? 14
      : donor.lastDonationType === "plasma"
        ? 28
        : PILOT_WHOLE_BLOOD_INTERVAL_DAYS;
  return days >= minDays;
}

export function isDonorEligibleForRequest(
  donor: DonorProfile,
  request: BloodRequest,
  now: Date = new Date()
): { eligible: boolean; distanceKm: number; reason?: string } {
  const distanceKm = haversineKm(donor.location, request.location);

  if (!donor.locationConsent) {
    return { eligible: false, distanceKm, reason: "no_location_consent" };
  }
  if (!donor.notificationOptIn) {
    return { eligible: false, distanceKm, reason: "opted_out" };
  }
  if (request.bloodGroupUnknown) {
    return { eligible: false, distanceKm, reason: "blood_group_unconfirmed" };
  }
  const component = request.bloodComponent ?? "prbc";
  if (component === "other" || component === "not_sure") {
    return { eligible: false, distanceKm, reason: "component_unconfirmed" };
  }
  if (!isComponentCompatible(donor.bloodGroup, request.bloodGroup, component)) {
    return { eligible: false, distanceKm, reason: "incompatible_blood_group" };
  }
  if (donor.screeningStatus !== "basic_criteria_satisfied") {
    return {
      eligible: false,
      distanceKm,
      reason:
        donor.screeningStatus === "possible_temporary_deferral"
          ? "temporary_deferral"
          : "eligibility_criteria_not_passed",
    };
  }
  if (!isIntervalEligible(donor, now)) {
    return { eligible: false, distanceKm, reason: "interval_not_elapsed" };
  }
  if (!isAvailabilityFresh(donor, now)) {
    return { eligible: false, distanceKm, reason: "availability_expired_or_paused" };
  }
  if (distanceKm > request.currentRadiusKm) {
    return { eligible: false, distanceKm, reason: "outside_radius" };
  }

  return { eligible: true, distanceKm };
}

/**
 * Determine target radius stage (5 -> 10 -> 25 km) from elapsed matching time.
 * Pilot timings are configurable via env vars.
 */
export function computeNextEscalationStage(
  request: BloodRequest,
  acceptedCount: number,
  now: Date = new Date()
): { nextStage: 1 | 2 | 3; nextRadiusKm: number; shouldEscalate: boolean } {
  if (
    request.status !== "matching" ||
    acceptedCount >= request.unitsRequested ||
    !request.matchingStartedAt
  ) {
    return {
      nextStage: request.escalationStage,
      nextRadiusKm: request.currentRadiusKm,
      shouldEscalate: false,
    };
  }

  const timings = getEscalationTimings();
  const stage2Minutes =
    typeof request.customStage2Minutes === "number" && request.customStage2Minutes > 0
      ? request.customStage2Minutes
      : request.urgency === "critical" || request.urgency === "emergency"
        ? Math.max(2, Math.min(timings.stage2Minutes, 5))
        : request.urgency === "scheduled" || request.urgency === "routine"
          ? Math.max(timings.stage2Minutes, 15)
          : timings.stage2Minutes;
  const stage3Minutes =
    typeof request.customStage3Minutes === "number" &&
    request.customStage3Minutes > stage2Minutes
      ? request.customStage3Minutes
      : request.urgency === "critical" || request.urgency === "emergency"
        ? Math.max(stage2Minutes + 2, Math.min(timings.stage3Minutes, 10))
        : request.urgency === "scheduled" || request.urgency === "routine"
          ? Math.max(timings.stage3Minutes, 30)
          : timings.stage3Minutes;
  const startedAt = new Date(request.matchingStartedAt).getTime();
  const elapsedMin = (now.getTime() - startedAt) / (1000 * 60);

  let targetStage: 1 | 2 | 3 = 1;
  let targetRadius = 5;

  if (elapsedMin >= stage3Minutes) {
    targetStage = 3;
    targetRadius = 25;
  } else if (elapsedMin >= stage2Minutes) {
    targetStage = 2;
    targetRadius = 10;
  }

  if (targetStage > request.escalationStage) {
    return {
      nextStage: targetStage,
      nextRadiusKm: targetRadius,
      shouldEscalate: true,
    };
  }

  return {
    nextStage: request.escalationStage,
    nextRadiusKm: request.currentRadiusKm,
    shouldEscalate: false,
  };
}

export function findSuspectedDuplicate(
  candidate: {
    requesterUid: string;
    hospitalName: string;
    bloodGroup: string;
    unitsRequested: number;
    neededByDate: string;
    location: { lat: number; lng: number };
  },
  activeRequests: BloodRequest[]
): { duplicate: BloodRequest; reason: string } | null {
  const normHospital = candidate.hospitalName.trim().toLowerCase();

  // Prefer pointing requesters to an already matching/in-progress request over another flagged record
  const prioritized = [...activeRequests].sort((a, b) => {
    const score = (s: BloodRequest["status"]) =>
      s === "matching" || s === "in_progress" ? 0 : s === "pending_review" ? 1 : 2;
    return score(a.status) - score(b.status);
  });

  for (const existing of prioritized) {
    if (
      existing.status !== "pending_review" &&
      existing.status !== "matching" &&
      existing.status !== "in_progress"
    ) {
      continue;
    }

    const sameRequester = existing.requesterUid === candidate.requesterUid;
    const sameHospital =
      existing.hospitalName.trim().toLowerCase() === normHospital;
    const sameGroup = existing.bloodGroup === candidate.bloodGroup;
    const sameDate = existing.neededByDate === candidate.neededByDate;
    const sameUnits = existing.unitsRequested === candidate.unitsRequested;
    const distance = haversineKm(existing.location, candidate.location);

    if (sameRequester && sameGroup && sameDate && (sameHospital || distance <= 1.5)) {
      return {
        duplicate: existing,
        reason: `Matches active request ${existing.id} for ${existing.bloodGroup} at ${existing.hospitalName} on ${existing.neededByDate}.`,
      };
    }

    if (sameHospital && sameGroup && sameUnits && sameDate && distance <= 0.5) {
      return {
        duplicate: existing,
        reason: `Similar active request ${existing.id} exists for ${existing.unitsRequested} unit(s) of ${existing.bloodGroup} at ${existing.hospitalName} on ${existing.neededByDate}.`,
      };
    }
  }

  return null;
}

export function sanitizeResponseForViewer(
  response: DonorResponse,
  requestStatus: BloodRequest["status"],
  viewerRole: string,
  viewerUid: string,
  isRequestOwner: boolean
): DonorResponse {
  const isDonorSelf = response.donorUid === viewerUid;
  const isAdmin = viewerRole === "admin";
  const isClosed =
    requestStatus === "fulfilled" ||
    requestStatus === "cancelled" ||
    requestStatus === "expired";

  // Donor self and admin can see own metadata; requester/hospital ONLY get contact AFTER acceptance AND while open.
  const canSeeContact =
    isDonorSelf ||
    isAdmin ||
    (!isClosed &&
      (response.status === "accepted" || response.status === "on_the_way") &&
      response.consentToShareContact &&
      (isRequestOwner ||
        viewerRole === "hospital" ||
        viewerRole === "blood_bank"));

  if (canSeeContact) {
    return response;
  }

  const sanitized: DonorResponse = { ...response };
  delete sanitized.sharedContactPhone;
  delete sanitized.sharedContactEmail;
  return sanitized;
}
