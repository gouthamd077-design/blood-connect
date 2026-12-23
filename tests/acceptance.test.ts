import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { DemoDataStore, resetDemoStateForTests } from "../src/lib/db/demo-store";
import { ConflictError } from "../src/lib/db/types";
import {
  computeNextEscalationStage,
  findSuspectedDuplicate,
  isDonorEligibleForRequest,
  sanitizeResponseForViewer,
} from "../src/lib/domain/matching";
import {
  BLOOD_GROUPS,
  MANDYA_CENTER,
  decodeBloodGroupParam,
  findPlaceByName,
  isComponentCompatible,
  isWithinKarnataka,
} from "../src/lib/domain/blood";
import { evaluatePreCheck } from "../src/lib/domain/eligibility";
import { generateCertificatePdf } from "../src/lib/services/certificate-pdf";
import { runMatchingForRequest, runScheduledEscalationAndExpiry } from "../src/lib/services/matching-service";
import {
  queryPublicStock,
  queryUnmappedDirectoryCentres,
  summarizeVerifiedCentresFromOrigin,
} from "../src/lib/services/stock-service";
import { OGD_SOURCE_META, OGD_STATES } from "../src/lib/db/ogd-directory";
import {
  SIMPLE_BLOOD_COMPONENTS,
  createInitialDemoState,
  getBloodBanksWithinRadius,
  getDemoNowMs,
  getDonorsWithDistances,
} from "../src/lib/demo/mandya-demo";
import { hashPassword, verifyPassword } from "../src/lib/security/password";

describe("BloodConnect PRD v2.0 Acceptance Tests", () => {
  let store: DemoDataStore;

  beforeEach(() => {
    process.env.DEMO_MODE = "true";
    process.env.DATA_BACKEND = "demo";
    resetDemoStateForTests();
    store = new DemoDataStore();
  });

  it("1. Authentication: password hashing, role separation & admin exclusion", async () => {
    const hash = hashPassword("SecretPass#2026");
    assert.equal(verifyPassword("SecretPass#2026", hash), true);
    assert.equal(verifyPassword("wrong", hash), false);

    const donor = await store.getUserByEmail("ananya@example.com");
    assert.ok(donor);
    assert.equal(donor.role, "donor");
    assert.notEqual(donor.role, "admin");

    const admin = await store.getUserByEmail("admin@bloodconnect.demo");
    assert.ok(admin);
    assert.equal(admin.role, "admin");
  });

  it("2. Matching: donors at 4, 9, 20, 30 km escalate 5 -> 10 -> 25 km, excluding 30 km & deferred", async () => {
    const now = new Date();
    const request = {
      id: "BC-REQ-TEST-MATCH",
      requesterUid: "usr_patient_asha",
      requesterName: "Asha Kumari",
      contactPhone: "+91 90000 10001",
      hospitalName: "Mandya Test Hospital",
      locality: "Mandya City",
      location: MANDYA_CENTER,
      bloodGroup: "O+" as const,
      unitsRequested: 3,
      neededByDate: now.toISOString().slice(0, 10),
      urgency: "emergency" as const,
      status: "matching" as const,
      currentRadiusKm: 5,
      escalationStage: 1 as 1 | 2 | 3,
      matchingStartedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    await store.saveBloodRequest(request);

    // Stage 1: 5 km — should invite Ananya (~3.7 km, O- compatible with O+), EXCLUDE Suresh (deferred), Karthik (~8.8 km), Meera (~20 km), Rohan (~30 km)
    const stage1 = await runMatchingForRequest(request, now);
    assert.equal(stage1.newlyInvitedCount, 1);
    let resps = await store.listResponsesForRequest(request.id);
    assert.deepEqual(
      resps.map((r) => r.donorUid),
      ["usr_donor_ananya"]
    );

    // Running matching again at same stage never invites same donor twice
    const repeat = await runMatchingForRequest(request, now);
    assert.equal(repeat.newlyInvitedCount, 0);

    // Stage 2: after 6 minutes -> 10 km — adds Karthik (~8.8 km)
    const t6 = new Date(now.getTime() + 6 * 60_000);
    const esc2 = computeNextEscalationStage(request, 0, t6);
    assert.equal(esc2.shouldEscalate, true);
    assert.equal(esc2.nextRadiusKm, 10);
    request.escalationStage = esc2.nextStage;
    request.currentRadiusKm = esc2.nextRadiusKm;
    await store.saveBloodRequest(request);
    await runMatchingForRequest(request, t6);
    resps = await store.listResponsesForRequest(request.id);
    assert.equal(resps.some((r) => r.donorUid === "usr_donor_karthik"), true);
    assert.equal(resps.some((r) => r.donorUid === "usr_donor_meera"), false);
    assert.equal(resps.some((r) => r.donorUid === "usr_donor_suresh"), false); // deferred

    // Stage 3: after 12 minutes -> 25 km — adds Meera (~20 km), STILL excludes Rohan (~30 km)
    const t12 = new Date(now.getTime() + 12 * 60_000);
    const esc3 = computeNextEscalationStage(request, 0, t12);
    assert.equal(esc3.nextRadiusKm, 25);
    request.escalationStage = esc3.nextStage;
    request.currentRadiusKm = esc3.nextRadiusKm;
    await store.saveBloodRequest(request);
    await runMatchingForRequest(request, t12);
    resps = await store.listResponsesForRequest(request.id);
    assert.equal(resps.some((r) => r.donorUid === "usr_donor_meera"), true);
    assert.equal(resps.some((r) => r.donorUid === "usr_donor_rohan"), false); // >25 km

    // Confirm deferred donor helper returns explicit reason
    const suresh = (await store.getDonorProfile("usr_donor_suresh"))!;
    const check = isDonorEligibleForRequest(suresh, request, t12);
    assert.equal(check.eligible, false);
    assert.equal(check.reason, "temporary_deferral");
  });

  it("3. Privacy: contact omitted before consent and again after closure", () => {
    const respInvited = {
      id: "r_d",
      requestId: "r",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      donorBloodGroup: "O-" as const,
      distanceKm: 3.7,
      radiusStageKm: 5,
      status: "invited" as const,
      consentToShareContact: false,
      sharedContactPhone: "+91 90000 20001",
      sharedContactEmail: "ananya@example.com",
      invitedAt: new Date().toISOString(),
    };

    const beforeConsent = sanitizeResponseForViewer(
      respInvited,
      "matching",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(beforeConsent.sharedContactPhone, undefined);
    assert.equal(beforeConsent.sharedContactEmail, undefined);

    const respAccepted = {
      ...respInvited,
      status: "accepted" as const,
      consentToShareContact: true,
    };

    const whileOpen = sanitizeResponseForViewer(
      respAccepted,
      "matching",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(whileOpen.sharedContactPhone, "+91 90000 20001");

    const afterClosure = sanitizeResponseForViewer(
      respAccepted,
      "fulfilled",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(afterClosure.sharedContactPhone, undefined);
    assert.equal(afterClosure.sharedContactEmail, undefined);
  });

  it("4. Stock & review: conflicting edits throw 409 Conflict; flagged request waits for approval", async () => {
    const updated = await store.updateStockAtomic({
      institutionId: "inst_mandya_general",
      bloodGroup: "O+",
      availableUnits: 7,
      reservedUnits: 1,
      issuedUnits: 5,
      expectedVersion: 1,
      updatedByUid: "usr_bank_mandya",
      updatedByName: "Kavitha S (Demo)",
    });
    assert.equal(updated.version, 2);

    await assert.rejects(
      () =>
        store.updateStockAtomic({
          institutionId: "inst_mandya_general",
          bloodGroup: "O+",
          availableUnits: 9,
          reservedUnits: 1,
          issuedUnits: 5,
          expectedVersion: 1, // stale!
          updatedByUid: "usr_bank_mandya",
          updatedByName: "Kavitha S (Demo)",
        }),
      ConflictError
    );

    // Flagged duplicate must not run matching before admin approval
    const flagged = await store.getBloodRequest("BC-REQ-2026-0002");
    assert.ok(flagged);
    assert.equal(flagged.status, "pending_review");
    const matchRes = await runMatchingForRequest(flagged);
    assert.equal(matchRes.newlyInvitedCount, 0);

    // Duplicate detector identifies matching active request
    const active = await store.listBloodRequests();
    const dup = findSuspectedDuplicate(
      {
        requesterUid: "usr_patient_asha",
        hospitalName: "PES Teaching Hospital Blood Unit (Demo)",
        bloodGroup: "O+",
        unitsRequested: 2,
        neededByDate: active.find((r) => r.id === "BC-REQ-2026-0001")!.neededByDate,
        location: { lat: 12.5276, lng: 76.8857 },
      },
      active
    );
    assert.ok(dup);
    assert.equal(dup.duplicate.id, "BC-REQ-2026-0001");
  });

  it("5. Donor impact: duplicate donation prevented; approval generates exactly one PDF certificate", async () => {
    const dup = await store.findDuplicateDonation(
      "usr_donor_ananya",
      (await store.getDonationRecord("don_demo_001"))!.donationDate,
      "Mandya District Blood Centre (Demo)"
    );
    assert.ok(dup);

    const cert1 = await store.issueCertificateOnce({
      id: "BC-CERT-TEST-1",
      donationRecordId: "don_demo_002",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      facilityName: "PES Teaching Hospital Blood Unit (Demo)",
      donationDate: "2026-12-01",
      status: "verified",
      issuedAt: new Date().toISOString(),
    });
    const cert2 = await store.issueCertificateOnce({
      id: "BC-CERT-TEST-2",
      donationRecordId: "don_demo_002",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      facilityName: "PES Teaching Hospital Blood Unit (Demo)",
      donationDate: "2026-12-01",
      status: "verified",
      issuedAt: new Date().toISOString(),
    });
    assert.equal(cert1.id, cert2.id);

    const pdfBytes = await generateCertificatePdf(cert1);
    assert.ok(pdfBytes.byteLength > 500);
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString("ascii");
    assert.equal(header, "%PDF-");
  });

  it("6. Notifications: one alert per event, stopped on expiry/cancellation", async () => {
    const created1 = await store.createNotificationIfAbsent({
      id: "n_test_1",
      userUid: "usr_donor_ananya",
      eventKey: "unique_event_abc",
      type: "donor_invitation",
      title: "Test alert",
      body: "Body",
      relatedRequestId: "BC-REQ-2026-0001",
      read: false,
      createdAt: new Date().toISOString(),
    });
    const created2 = await store.createNotificationIfAbsent({
      id: "n_test_2",
      userUid: "usr_donor_ananya",
      eventKey: "unique_event_abc",
      type: "donor_invitation",
      title: "Duplicate alert",
      body: "Body",
      relatedRequestId: "BC-REQ-2026-0001",
      read: false,
      createdAt: new Date().toISOString(),
    });
    assert.equal(created1, true);
    assert.equal(created2, false);

    // Expire request far in future and confirm alerts stop
    const summary = await runScheduledEscalationAndExpiry(
      new Date(Date.now() + 72 * 3600_000)
    );
    assert.ok(summary.expired >= 1);
    const notifs = await store.listNotificationsForUser("usr_donor_ananya");
    const stopped = notifs.filter((n) => n.relatedRequestId === "BC-REQ-2026-0001");
    assert.ok(stopped.every((n) => n.stopped === true));
  });

  it("7. Pre-check rules: deterministic preliminary outcome without granting clearance", () => {
    const ok = evaluatePreCheck({
      age: "24",
      weightKg: "58",
      previousDonation: "no",
      generalHealth: "yes",
      recentInfection: "no",
      recentProcedures: "no",
      medicationTreatment: "no",
      recentVaccination: "no",
      dentalWork: "no",
      recentTravel: "no",
      pregnancyPostpartum: "na",
      hydrationMeals: "yes",
    });
    assert.equal(ok.outcome, "basic_criteria_satisfied");

    const deferred = evaluatePreCheck({
      age: "24",
      weightKg: "40",
      generalHealth: "yes",
    });
    assert.equal(deferred.outcome, "possible_temporary_deferral");

    const review = evaluatePreCheck({
      age: "24",
      weightKg: "58",
      generalHealth: "not_sure",
    });
    assert.equal(review.outcome, "medical_review_required");
  });

  it("8. Find blood: Karnataka-wide coordinates, radius filtering (5/10/25+ km), closest-first order", async () => {
    // Mysuru origin: Srirangapatna (~15 km) must rank closer than Mandya (~40 km)
    const mysuru = findPlaceByName("Mysuru");
    assert.ok(mysuru);
    assert.equal(isWithinKarnataka(mysuru), true);

    const mysuru10 = await queryPublicStock({
      origin: mysuru,
      maxDistanceKm: 10,
      sortBy: "distance",
    });
    assert.equal(mysuru10.length, 0);

    const mysuru25 = await queryPublicStock({
      bloodGroup: "O+",
      origin: mysuru,
      maxDistanceKm: 25,
      sortBy: "distance",
    });
    assert.equal(mysuru25.length, 1);
    assert.equal(mysuru25[0]!.institutionId, "inst_srirangapatna_centre");

    const mysuruAll = await queryPublicStock({
      bloodGroup: "O+",
      origin: mysuru,
      maxDistanceKm: 100,
      sortBy: "distance",
    });
    assert.equal(mysuruAll.length, 3);
    assert.ok(mysuruAll[0]!.distanceKm <= mysuruAll[1]!.distanceKm);
    assert.ok(mysuruAll[1]!.distanceKm <= mysuruAll[2]!.distanceKm);
    assert.equal(mysuruAll[0]!.institutionId, "inst_srirangapatna_centre");

    // Mandya 5 km excludes Srirangapatna (~24.6 km) while 25 km includes it
    const mandya5 = await queryPublicStock({
      bloodGroup: "O-",
      origin: MANDYA_CENTER,
      maxDistanceKm: 5,
      sortBy: "distance",
    });
    assert.equal(mandya5.length, 2);
    // Closest-first even though Mandya District Blood Centre has 0 O- units (unavailable)
    assert.ok(mandya5[0]!.distanceKm <= mandya5[1]!.distanceKm);
    assert.equal(mandya5[0]!.institutionId, "inst_mandya_general");

    // Bengaluru 25 km returns 0 centres and nearestOutsideRadius points to Mandya (~85–95 km)
    const bengaluru = findPlaceByName("Bengaluru");
    assert.ok(bengaluru);
    const blr25 = await queryPublicStock({
      origin: bengaluru,
      maxDistanceKm: 25,
      sortBy: "distance",
    });
    assert.equal(blr25.length, 0);
    const blrSummary = await summarizeVerifiedCentresFromOrigin(bengaluru);
    assert.equal(blrSummary.totalVerifiedCentres, 3);
    assert.ok(blrSummary.nearestCentre && blrSummary.nearestCentre.distanceKm > 70);

    // Hubballi works as Karnataka location; outside Karnataka flag behaves correctly
    const hubballi = findPlaceByName("Hubballi");
    assert.ok(hubballi);
    assert.equal(isWithinKarnataka(hubballi), true);
    assert.equal(isWithinKarnataka({ lat: 28.6139, lng: 77.209 }), false);
  });

  it("9. Multi-state OGD Sep 2015 directory: 36 states/UTs, 30/31 KA districts, zero invented stock", async () => {
    assert.equal(OGD_STATES.length, 36);
    assert.equal(OGD_SOURCE_META.retainedCount, 2927);

    // Searching Bengaluru with historic directory returns real Bengaluru centres (never stock invented)
    const bengaluru = findPlaceByName("Bengaluru")!;
    const blrResults = await queryPublicStock({
      origin: bengaluru,
      maxDistanceKm: 25,
      state: "Karnataka",
      includeHistoricDirectory: true,
      sortBy: "distance",
      maxCentres: 100,
    });
    assert.ok(blrResults.length > 20, `Expected >20 Bengaluru entries, got ${blrResults.length}`);
    for (const r of blrResults) {
      if (r.dataSource === "ogd_sep_2015") {
        assert.equal(r.availableUnits, null);
        assert.equal(r.freshnessState, "unreported");
        assert.equal(r.verified, false);
      }
    }

    // Karnataka covers 30/31 official districts
    const kaSummary = await summarizeVerifiedCentresFromOrigin(
      bengaluru,
      600,
      null,
      { stateFilter: "Karnataka", includeHistoricDirectory: true }
    );
    assert.equal(kaSummary.districtBreakdown.length, 30);
    assert.equal(kaSummary.stateBreakdown.length, 36);

    // Non-Karnataka states (e.g. Tamil Nadu / Maharashtra) keep unmapped entries accessible
    const tnUnmapped = queryUnmappedDirectoryCentres({ state: "Tamil Nadu", limit: 20 });
    assert.ok(tnUnmapped.total > 0);
    assert.equal(tnUnmapped.items[0]!.locationPrecision, "none");
  });

  it("10. Component-specific compatibility & hospital verification gate", async () => {
    // PRBC: O- can donate to A+
    assert.equal(isComponentCompatible("O-", "A+", "prbc"), true);
    // Whole blood: strict ABO/RhD match preferred
    assert.equal(isComponentCompatible("O-", "A+", "whole_blood"), false);
    assert.equal(isComponentCompatible("A+", "A+", "whole_blood"), true);
    // FFP (reverse ABO plasma compatibility): AB+ can donate to O+, O- cannot donate to AB+
    assert.equal(isComponentCompatible("AB+", "O+", "ffp"), true);
    assert.equal(isComponentCompatible("O-", "AB+", "ffp"), false);
    // Unconfirmed products never auto-match
    assert.equal(isComponentCompatible("O-", "O-", "not_sure"), false);
    assert.equal(isComponentCompatible("O-", "O-", "other"), false);

    // Pending hospital verification MUST NOT start donor matching
    const now = new Date();
    const pendingReq = {
      id: "BC-REQ-TEST-HOSP-GATE",
      requesterUid: "usr_patient_asha",
      requesterName: "Asha Kumari",
      patientName: "Patient Demo",
      contactPhone: "+91 90000 10001",
      hospitalName: "Mandya Test Hospital",
      locality: "Mandya City",
      location: MANDYA_CENTER,
      bloodGroup: "O+" as const,
      bloodComponent: "prbc" as const,
      unitsRequested: 2,
      neededByDate: now.toISOString().slice(0, 10),
      urgency: "critical" as const,
      status: "pending_hospital_verification" as const,
      currentRadiusKm: 5,
      escalationStage: 1 as 1 | 2 | 3,
      expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    await store.saveBloodRequest(pendingReq);
    const blockedMatch = await runMatchingForRequest(pendingReq, now);
    assert.equal(blockedMatch.newlyInvitedCount, 0);

    // Custom escalation timings honoured
    const matchingReq = {
      ...pendingReq,
      status: "matching" as const,
      matchingStartedAt: now.toISOString(),
      customStage2Minutes: 2,
      customStage3Minutes: 4,
    };
    const esc = computeNextEscalationStage(
      matchingReq,
      0,
      new Date(now.getTime() + 3 * 60_000)
    );
    assert.equal(esc.shouldEscalate, true);
    assert.equal(esc.nextRadiusKm, 10);
  });

  it("11. Strict donor eligibility gate: unscreened & review-required donors cannot be matched", async () => {
    const now = new Date();
    const ananya = (await store.getDonorProfile("usr_donor_ananya"))!;
    const req = {
      id: "BC-REQ-TEST-ELIG-GATE",
      requesterUid: "usr_patient_asha",
      requesterName: "Asha Kumari",
      contactPhone: "+91 90000 10001",
      hospitalName: "Mandya Test Hospital",
      locality: "Mandya City",
      location: MANDYA_CENTER,
      bloodGroup: "O+" as const,
      bloodComponent: "prbc" as const,
      unitsRequested: 1,
      neededByDate: now.toISOString().slice(0, 10),
      urgency: "urgent" as const,
      status: "matching" as const,
      currentRadiusKm: 10,
      escalationStage: 2 as 1 | 2 | 3,
      matchingStartedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // Unscreened donor MUST be blocked
    const unscreened = isDonorEligibleForRequest(
      { ...ananya, screeningStatus: "not_completed" },
      req,
      now
    );
    assert.equal(unscreened.eligible, false);
    assert.equal(unscreened.reason, "eligibility_criteria_not_passed");

    // Medical review required donor MUST be blocked
    const review = isDonorEligibleForRequest(
      { ...ananya, screeningStatus: "medical_review_required" },
      req,
      now
    );
    assert.equal(review.eligible, false);
    assert.equal(review.reason, "eligibility_criteria_not_passed");

    // Donor who passed basic criteria IS eligible for preliminary matching
    const passed = isDonorEligibleForRequest(
      { ...ananya, screeningStatus: "basic_criteria_satisfied" },
      req,
      now
    );
    assert.equal(passed.eligible, true);
  });

  it("12. On-the-way donor status: contact visible while open+consented, stripped after closure", () => {
    const respOnTheWay = {
      id: "r_otw",
      requestId: "r",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      donorBloodGroup: "O-" as const,
      distanceKm: 3.7,
      radiusStageKm: 5,
      status: "on_the_way" as const,
      consentToShareContact: true,
      sharedContactPhone: "+91 90000 20001",
      sharedContactEmail: "ananya@example.com",
      invitedAt: new Date().toISOString(),
    };

    const whileMatching = sanitizeResponseForViewer(
      respOnTheWay,
      "matching",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(whileMatching.sharedContactPhone, "+91 90000 20001");
    assert.equal(whileMatching.sharedContactEmail, "ananya@example.com");

    const withoutConsent = sanitizeResponseForViewer(
      { ...respOnTheWay, consentToShareContact: false },
      "matching",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(withoutConsent.sharedContactPhone, undefined);
    assert.equal(withoutConsent.sharedContactEmail, undefined);

    const afterFulfilled = sanitizeResponseForViewer(
      respOnTheWay,
      "fulfilled",
      "patient",
      "usr_patient_asha",
      true
    );
    assert.equal(afterFulfilled.sharedContactPhone, undefined);
    assert.equal(afterFulfilled.sharedContactEmail, undefined);
  });

  it("13. Mandya Demo: 32 donors across all 8 blood groups give exact 2 / 3 / 4 at 5 / 10 / 25 km", () => {
    const now = new Date();
    const state = createInitialDemoState(now);
    const mandyaHosp = state.hospitals[0]!;
    const maddurHosp = state.hospitals[1]!;
    const demoNow = getDemoNowMs(state, now.getTime());

    assert.equal(state.donors.length, 32);
    assert.equal(state.bloodBanks.length, 3);
    assert.equal(state.hospitals.length, 2);
    assert.equal(state.camps.length, 2);

    // Every single blood group MUST return 2 / 3 / 4 individual donors at 5 / 10 / 25 km
    for (const bg of BLOOD_GROUPS) {
      const r5 = getDonorsWithDistances(state.donors, mandyaHosp, 5, demoNow, {
        bloodGroup: bg,
      });
      const r10 = getDonorsWithDistances(state.donors, mandyaHosp, 10, demoNow, {
        bloodGroup: bg,
      });
      const r25 = getDonorsWithDistances(state.donors, mandyaHosp, 25, demoNow, {
        bloodGroup: bg,
      });
      assert.equal(r5.length, 2, `Expected 2 donors at 5 km for ${bg}`);
      assert.equal(r10.length, 3, `Expected 3 donors at 10 km for ${bg}`);
      assert.equal(r25.length, 4, `Expected 4 donors at 25 km for ${bg}`);
      assert.ok(r5[0]!.distanceKm <= 2, `Donor 1 for ${bg} should be <= 2 km`);
      assert.ok(
        r5[1]!.distanceKm >= 2 && r5[1]!.distanceKm <= 5,
        `Donor 2 for ${bg} should be 2-5 km`
      );
      assert.ok(
        r10[2]!.distanceKm > 5 && r10[2]!.distanceKm <= 10,
        `Donor 3 for ${bg} should be 5-10 km`
      );
      assert.ok(
        r25[3]!.distanceKm > 10 && r25[3]!.distanceKm <= 25,
        `Donor 4 for ${bg} should be 10-25 km`
      );
    }

    // Verify exact A+ requested donor names
    const aPos25 = getDonorsWithDistances(state.donors, mandyaHosp, 25, demoNow, {
      bloodGroup: "A+",
    });
    assert.deepEqual(
      aPos25.map((d) => d.donor.name),
      ["Rahul Gowda", "Kiran Kumar", "Darshan M", "Naveen Kumar"]
    );

    // Reducing back to 5 km immediately removes Donor 3 & Donor 4
    const bPosBackTo5 = getDonorsWithDistances(state.donors, mandyaHosp, 5, demoNow, {
      bloodGroup: "B+",
    });
    assert.deepEqual(
      bPosBackTo5.map((d) => d.donor.name),
      ["Rahul K", "Sneha M"]
    );

    // Switching center hospital to Maddur makes the Maddur-area donor (Ananya S) closest for B+
    const fromMaddur = getDonorsWithDistances(state.donors, maddurHosp, 25, demoNow, {
      bloodGroup: "B+",
    });
    assert.equal(fromMaddur[0]!.donor.name, "Ananya S");

    // Verify + symbol URL decoding fix
    assert.equal(decodeBloodGroupParam("A "), "A+");
    assert.equal(decodeBloodGroupParam("O "), "O+");
    assert.equal(decodeBloodGroupParam("AB "), "AB+");
    assert.equal(decodeBloodGroupParam("B+"), "B+");
    assert.equal(decodeBloodGroupParam("A-"), "A-");
    assert.equal(decodeBloodGroupParam("A−"), "A-");
    assert.equal(decodeBloodGroupParam("A"), null);

    // Blood banks filter dynamically too
    assert.equal(getBloodBanksWithinRadius(state.bloodBanks, mandyaHosp, 5).length, 2);
    assert.equal(getBloodBanksWithinRadius(state.bloodBanks, mandyaHosp, 25).length, 3);
  });

  it("14. Mandya Demo: +7 days hides unconfirmed donors, reconfirm restores; 6 simple components exist", () => {
    const now = new Date();
    const state = createInitialDemoState(now);
    const mandyaHosp = state.hospitals[0]!;

    // Advance demo clock by exactly 7 days -> all unconfirmed donors (0–3 days ago) expire!
    state.clockOffsetDays = 7;
    const after7Ms = getDemoNowMs(state, now.getTime());
    const after7 = getDonorsWithDistances(state.donors, mandyaHosp, 25, after7Ms, {
      bloodGroup: "A+",
    });
    assert.equal(after7.length, 0);

    // Reconfirm Rahul Gowda -> Rahul Gowda reappears immediately
    state.donors = state.donors.map((d) =>
      d.id === "demo_donor_apos_1"
        ? { ...d, confirmedAt: new Date(after7Ms).toISOString(), availability: "available" }
        : d
    );
    const afterConfirm = getDonorsWithDistances(state.donors, mandyaHosp, 25, after7Ms, {
      bloodGroup: "A+",
    });
    assert.deepEqual(
      afterConfirm.map((d) => d.donor.name),
      ["Rahul Gowda"]
    );

    // Verify all 6 simple component cards exist with full names
    assert.equal(SIMPLE_BLOOD_COMPONENTS.length, 6);
    assert.deepEqual(
      SIMPLE_BLOOD_COMPONENTS.map((c) => c.title),
      [
        "Whole Blood",
        "Packed Red Blood Cells",
        "Fresh Frozen Plasma",
        "Platelets",
        "Cryoprecipitate",
        "I Don't Know",
      ]
    );
  });
});
