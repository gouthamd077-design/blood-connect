import { getStore } from "../db";
import {
  computeNextEscalationStage,
  isDonorEligibleForRequest,
} from "../domain/matching";
import { getBloodComponentLabel } from "../domain/blood";
import { randomId } from "../security/password";
import type { BloodRequest } from "../types";

export interface MatchRunResult {
  requestId: string;
  radiusKm: number;
  stage: number;
  newlyInvitedCount: number;
  totalInvitedCount: number;
  acceptedCount: number;
  expired: boolean;
}

/**
 * Matches eligible opted-in donors within request.currentRadiusKm.
 * Never notifies the same donor twice for one request.
 * Never runs on flagged/pending_review or closed requests.
 */
export async function runMatchingForRequest(
  request: BloodRequest,
  now: Date = new Date()
): Promise<MatchRunResult> {
  const store = getStore();

  // Check expiry first
  if (
    (request.status === "matching" || request.status === "pending_review") &&
    new Date(request.expiresAt).getTime() <= now.getTime()
  ) {
    request.status = "expired";
    request.closedAt = now.toISOString();
    request.closureNotes = "Request expired automatically past deadline.";
    request.updatedAt = now.toISOString();
    await store.saveBloodRequest(request);
    await store.stopNotificationsForRequest(request.id);

    const existing = await store.listResponsesForRequest(request.id);
    for (const resp of existing) {
      if (resp.status === "invited") {
        resp.status = "expired";
        await store.saveDonorResponse(resp);
      }
    }

    return {
      requestId: request.id,
      radiusKm: request.currentRadiusKm,
      stage: request.escalationStage,
      newlyInvitedCount: 0,
      totalInvitedCount: existing.length,
      acceptedCount: existing.filter((r) => r.status === "accepted").length,
      expired: true,
    };
  }

  if (request.status !== "matching") {
    const existing = await store.listResponsesForRequest(request.id);
    return {
      requestId: request.id,
      radiusKm: request.currentRadiusKm,
      stage: request.escalationStage,
      newlyInvitedCount: 0,
      totalInvitedCount: existing.length,
      acceptedCount: existing.filter((r) => r.status === "accepted").length,
      expired: false,
    };
  }

  const allDonors = await store.listDonorProfiles();
  let newlyInvitedCount = 0;

  for (const donor of allDonors) {
    const check = isDonorEligibleForRequest(donor, request, now);
    if (!check.eligible) continue;

    const created = await store.createDonorInvitationIfAbsent({
      id: `${request.id}_${donor.uid}`,
      requestId: request.id,
      donorUid: donor.uid,
      donorName: donor.name,
      donorBloodGroup: donor.bloodGroup,
      distanceKm: check.distanceKm,
      radiusStageKm: request.currentRadiusKm,
      status: "invited",
      consentToShareContact: false,
      invitedAt: now.toISOString(),
    });

    if (created) {
      newlyInvitedCount += 1;
      const compLabel = getBloodComponentLabel(
        request.bloodComponent,
        request.bloodComponentOther
      );
      await store.createNotificationIfAbsent({
        id: randomId("notif", 8),
        userUid: donor.uid,
        eventKey: `invite:${request.id}:${donor.uid}`,
        type: "donor_invitation",
        title: `Verified request: ${request.bloodGroup} ${compLabel}`,
        body: `${request.hospitalName} (hospital verified) needs ${request.unitsRequested} unit(s) of ${request.bloodGroup} ${compLabel} (${request.urgency}). Respond to accept or decline privately.`,
        relatedRequestId: request.id,
        link: "/dashboard/donor",
        read: false,
        createdAt: now.toISOString(),
      });
    }
  }

  const responses = await store.listResponsesForRequest(request.id);
  return {
    requestId: request.id,
    radiusKm: request.currentRadiusKm,
    stage: request.escalationStage,
    newlyInvitedCount,
    totalInvitedCount: responses.length,
    acceptedCount: responses.filter((r) => r.status === "accepted").length,
    expired: false,
  };
}

/**
 * Scheduled server task to escalate active matching requests (5 -> 10 -> 25 km)
 * and expire overdue requests while stopping alerts.
 */
export async function runScheduledEscalationAndExpiry(
  now: Date = new Date()
): Promise<{
  processed: number;
  escalated: number;
  expired: number;
  newlyInvited: number;
}> {
  const store = getStore();
  const requests = await store.listBloodRequests();
  let processed = 0;
  let escalated = 0;
  let expired = 0;
  let newlyInvited = 0;

  for (const req of requests) {
    if (req.status !== "matching" && req.status !== "pending_review") continue;
    processed += 1;

    if (new Date(req.expiresAt).getTime() <= now.getTime()) {
      const res = await runMatchingForRequest(req, now);
      if (res.expired) expired += 1;
      continue;
    }

    if (req.status === "matching") {
      const responses = await store.listResponsesForRequest(req.id);
      const acceptedCount = responses.filter(
        (r) => r.status === "accepted"
      ).length;
      const esc = computeNextEscalationStage(req, acceptedCount, now);

      if (esc.shouldEscalate) {
        req.escalationStage = esc.nextStage;
        req.currentRadiusKm = esc.nextRadiusKm;
        req.lastEscalatedAt = now.toISOString();
        req.updatedAt = now.toISOString();
        await store.saveBloodRequest(req);
        escalated += 1;

        await store.createNotificationIfAbsent({
          id: randomId("notif", 8),
          userUid: req.requesterUid,
          eventKey: `escalate:${req.id}:stage_${esc.nextStage}`,
          type: "request_status",
          title: `Search radius expanded to ${esc.nextRadiusKm} km`,
          body: `Request ${req.id} expanded to ${esc.nextRadiusKm} km because accepted responses are still below ${req.unitsRequested} unit(s). Check nearby blood bank stock too.`,
          relatedRequestId: req.id,
          link: `/requests/${req.id}`,
          read: false,
          createdAt: now.toISOString(),
        });
      }

      const matchRes = await runMatchingForRequest(req, now);
      newlyInvited += matchRes.newlyInvitedCount;
    }
  }

  return { processed, escalated, expired, newlyInvited };
}
