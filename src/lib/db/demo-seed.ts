import { BLOOD_GROUPS, bloodGroupKey } from "../domain/blood";
import { hashPassword } from "../security/password";
import type {
  AdminLogRecord,
  BloodRequest,
  BloodStockEntry,
  CertificateRecord,
  DonationRecord,
  DonorProfile,
  DonorResponse,
  EvidenceBlob,
  InstitutionProfile,
  NotificationRecord,
  PasswordResetRecord,
  PatientProfile,
  ReportRecord,
  ScreeningRecord,
  SessionRecord,
  UserRecord,
  VerificationRecord,
} from "../types";

export interface DemoDatabaseState {
  users: Record<string, UserRecord>;
  donorProfiles: Record<string, DonorProfile>;
  patientProfiles: Record<string, PatientProfile>;
  institutions: Record<string, InstitutionProfile>;
  bloodStock: Record<string, BloodStockEntry>;
  bloodRequests: Record<string, BloodRequest>;
  donorResponses: Record<string, DonorResponse>;
  screeningRecords: Record<string, ScreeningRecord>;
  donationRecords: Record<string, DonationRecord>;
  verificationRecords: Record<string, VerificationRecord>;
  certificates: Record<string, CertificateRecord>;
  notifications: Record<string, NotificationRecord>;
  reports: Record<string, ReportRecord>;
  adminLogs: AdminLogRecord[];
  sessions: Record<string, SessionRecord>;
  passwordResets: Record<string, PasswordResetRecord>;
  evidenceBlobs: Record<string, EvidenceBlob>;
  counters: {
    requestSeq: number;
    certSeq: number;
  };
}

export function buildDemoSeed(now: Date = new Date()): DemoDatabaseState {
  const iso = (offsetHours = 0) =>
    new Date(now.getTime() + offsetHours * 3600 * 1000).toISOString();
  const dateStr = (offsetDays = 0) =>
    new Date(now.getTime() + offsetDays * 86400 * 1000)
      .toISOString()
      .slice(0, 10);

  const users: Record<string, UserRecord> = {
    usr_patient_asha: {
      uid: "usr_patient_asha",
      email: "asha@example.com",
      displayName: "Asha Kumari",
      role: "patient",
      phone: "+91 90000 10001",
      passwordHash: hashPassword("Patient@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-240),
      updatedAt: iso(-24),
    },
    usr_donor_ananya: {
      uid: "usr_donor_ananya",
      email: "ananya@example.com",
      displayName: "Ananya Rao",
      role: "donor",
      phone: "+91 90000 20001",
      passwordHash: hashPassword("Donor@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-400),
      updatedAt: iso(-2),
    },
    usr_donor_karthik: {
      uid: "usr_donor_karthik",
      email: "karthik@example.com",
      displayName: "Karthik Gowda",
      role: "donor",
      phone: "+91 90000 20002",
      passwordHash: hashPassword("Donor@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-360),
      updatedAt: iso(-4),
    },
    usr_donor_meera: {
      uid: "usr_donor_meera",
      email: "meera@example.com",
      displayName: "Meera N",
      role: "donor",
      phone: "+91 90000 20003",
      passwordHash: hashPassword("Donor@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-320),
      updatedAt: iso(-3),
    },
    usr_donor_rohan: {
      uid: "usr_donor_rohan",
      email: "rohan@example.com",
      displayName: "Rohan Kulkarni",
      role: "donor",
      phone: "+91 90000 20004",
      passwordHash: hashPassword("Donor@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-280),
      updatedAt: iso(-3),
    },
    usr_donor_suresh: {
      uid: "usr_donor_suresh",
      email: "suresh@example.com",
      displayName: "Suresh Babu",
      role: "donor",
      phone: "+91 90000 20005",
      passwordHash: hashPassword("Donor@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-200),
      updatedAt: iso(-10),
    },
    usr_hosp_pes: {
      uid: "usr_hosp_pes",
      email: "staff.pes@example.com",
      displayName: "Dr. Nandish M (Demo)",
      role: "hospital",
      phone: "+91 8232 000101",
      passwordHash: hashPassword("Hospital@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-500),
      updatedAt: iso(-5),
    },
    usr_bank_mandya: {
      uid: "usr_bank_mandya",
      email: "bank.mandya@example.com",
      displayName: "Kavitha S (Demo)",
      role: "blood_bank",
      phone: "+91 8232 000102",
      passwordHash: hashPassword("Bank@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-600),
      updatedAt: iso(-1),
    },
    usr_hosp_kaveri: {
      uid: "usr_hosp_kaveri",
      email: "pending.kaveri@example.com",
      displayName: "Praveen K (Demo)",
      role: "hospital",
      phone: "+91 8232 000109",
      passwordHash: hashPassword("Pending@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-18),
      updatedAt: iso(-18),
    },
    usr_bank_srirangapatna: {
      uid: "usr_bank_srirangapatna",
      email: "bank.srp@example.com",
      displayName: "Lakshmi R (Demo)",
      role: "blood_bank",
      phone: "+91 8236 000201",
      passwordHash: hashPassword("Bank@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-420),
      updatedAt: iso(-6),
    },
    usr_admin_pilot: {
      uid: "usr_admin_pilot",
      email: "admin@bloodconnect.demo",
      displayName: "Pilot Administrator",
      role: "admin",
      phone: "+91 8232 000999",
      passwordHash: hashPassword("Admin@2026!"),
      authProvider: "password",
      onboardingComplete: true,
      createdAt: iso(-720),
      updatedAt: iso(-1),
    },
  };

  const patientProfiles: Record<string, PatientProfile> = {
    usr_patient_asha: {
      uid: "usr_patient_asha",
      name: "Asha Kumari",
      email: "asha@example.com",
      phone: "+91 90000 10001",
      city: "Mandya",
      createdAt: iso(-240),
      updatedAt: iso(-24),
    },
  };

  // Donors placed at ~3.8 km, ~8.9 km, ~20.1 km, and ~30.2 km from Mandya Centre (12.5218, 76.8951)
  const donorProfiles: Record<string, DonorProfile> = {
    usr_donor_ananya: {
      uid: "usr_donor_ananya",
      name: "Ananya Rao",
      email: "ananya@example.com",
      phone: "+91 90000 20001",
      age: 24,
      bloodGroup: "O-",
      city: "Mandya",
      locality: "PES College Road",
      location: { lat: 12.551, lng: 76.912 }, // ~3.7 km from centre
      locationConsent: true,
      preferredContact: "phone",
      available: true,
      availabilityConfirmedAt: iso(-2),
      availabilityExpiresAt: iso(22),
      pausedByDonor: false,
      lastDonationDate: dateStr(-140),
      lastDonationType: "whole_blood",
      screeningStatus: "basic_criteria_satisfied",
      screeningUpdatedAt: iso(-24),
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: iso(-400),
      updatedAt: iso(-2),
    },
    usr_donor_karthik: {
      uid: "usr_donor_karthik",
      name: "Karthik Gowda",
      email: "karthik@example.com",
      phone: "+91 90000 20002",
      age: 28,
      bloodGroup: "O+",
      city: "Mandya",
      locality: "Induvalu",
      location: { lat: 12.5645, lng: 76.963 }, // ~8.8 km from centre
      locationConsent: true,
      preferredContact: "phone",
      available: true,
      availabilityConfirmedAt: iso(-3),
      availabilityExpiresAt: iso(21),
      pausedByDonor: false,
      lastDonationDate: dateStr(-180),
      lastDonationType: "whole_blood",
      screeningStatus: "basic_criteria_satisfied",
      screeningUpdatedAt: iso(-72),
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: iso(-360),
      updatedAt: iso(-3),
    },
    usr_donor_meera: {
      uid: "usr_donor_meera",
      name: "Meera N",
      email: "meera@example.com",
      phone: "+91 90000 20003",
      age: 26,
      bloodGroup: "O-",
      city: "Mandya",
      locality: "Maddur",
      location: { lat: 12.602, lng: 77.06 }, // ~20.0 km from centre
      locationConsent: true,
      preferredContact: "sms",
      available: true,
      availabilityConfirmedAt: iso(-4),
      availabilityExpiresAt: iso(20),
      pausedByDonor: false,
      lastDonationDate: dateStr(-210),
      lastDonationType: "whole_blood",
      screeningStatus: "basic_criteria_satisfied",
      screeningUpdatedAt: iso(-48),
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: iso(-320),
      updatedAt: iso(-4),
    },
    usr_donor_rohan: {
      uid: "usr_donor_rohan",
      name: "Rohan Kulkarni",
      email: "rohan@example.com",
      phone: "+91 90000 20004",
      age: 31,
      bloodGroup: "O-",
      city: "Mandya",
      locality: "Pandavapura North",
      location: { lat: 12.5218, lng: 76.618 }, // ~30.1 km from centre (excluded)
      locationConsent: true,
      preferredContact: "phone",
      available: true,
      availabilityConfirmedAt: iso(-2),
      availabilityExpiresAt: iso(22),
      pausedByDonor: false,
      lastDonationDate: dateStr(-160),
      lastDonationType: "whole_blood",
      screeningStatus: "basic_criteria_satisfied",
      screeningUpdatedAt: iso(-48),
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: iso(-280),
      updatedAt: iso(-2),
    },
    usr_donor_suresh: {
      uid: "usr_donor_suresh",
      name: "Suresh Babu",
      email: "suresh@example.com",
      phone: "+91 90000 20005",
      age: 29,
      bloodGroup: "O+",
      city: "Mandya",
      locality: "Ashok Nagar",
      location: { lat: 12.5174, lng: 76.8998 }, // ~0.7 km from centre, deferred
      locationConsent: true,
      preferredContact: "phone",
      available: true,
      availabilityConfirmedAt: iso(-1),
      availabilityExpiresAt: iso(23),
      pausedByDonor: false,
      lastDonationDate: dateStr(-30),
      lastDonationType: "whole_blood",
      screeningStatus: "possible_temporary_deferral",
      screeningUpdatedAt: iso(-12),
      notificationOptIn: true,
      pushEnabled: false,
      achievementsPublic: false,
      createdAt: iso(-200),
      updatedAt: iso(-12),
    },
  };

  const institutions: Record<string, InstitutionProfile> = {
    inst_mandya_general: {
      id: "inst_mandya_general",
      ownerUid: "usr_bank_mandya",
      type: "blood_bank",
      legalName: "Mandya District Blood Centre (Demo)",
      registrationNumber: "DEMO-KA-MDY-BB-001",
      representativeName: "Kavitha S (Demo)",
      address: "Hospital Road, Subhash Nagar, Mandya 571401",
      locality: "Subhash Nagar",
      city: "Mandya",
      location: { lat: 12.5252, lng: 76.8981 },
      contactPhone: "+91 8232 000102",
      contactEmail: "bank.mandya@example.com",
      hours: "24 hours (demo listing)",
      verificationStatus: "verified",
      clinicalPermissionsGranted: true,
      evidenceFileName: "demo-licence-placeholder.txt",
      verificationNotes: "Fictional verified demo blood centre for pilot walkthrough.",
      verifiedBy: "usr_admin_pilot",
      verifiedAt: iso(-500),
      createdAt: iso(-600),
      updatedAt: iso(-1),
    },
    inst_pes_hospital: {
      id: "inst_pes_hospital",
      ownerUid: "usr_hosp_pes",
      type: "hospital",
      legalName: "PES Teaching Hospital Blood Unit (Demo)",
      registrationNumber: "DEMO-KA-MDY-HP-002",
      representativeName: "Dr. Nandish M (Demo)",
      address: "PES College Road, Mandya 571401",
      locality: "PES College Road",
      city: "Mandya",
      location: { lat: 12.5276, lng: 76.8857 },
      contactPhone: "+91 8232 000101",
      contactEmail: "staff.pes@example.com",
      hours: "24 hours (demo listing)",
      verificationStatus: "verified",
      clinicalPermissionsGranted: true,
      evidenceFileName: "demo-registration-placeholder.txt",
      verificationNotes: "Fictional verified demo hospital for pilot walkthrough.",
      verifiedBy: "usr_admin_pilot",
      verifiedAt: iso(-450),
      createdAt: iso(-500),
      updatedAt: iso(-5),
    },
    inst_srirangapatna_centre: {
      id: "inst_srirangapatna_centre",
      ownerUid: "usr_bank_srirangapatna",
      type: "blood_bank",
      legalName: "Srirangapatna Voluntary Blood Unit (Demo)",
      registrationNumber: "DEMO-KA-SRP-BB-003",
      representativeName: "Lakshmi R (Demo)",
      address: "Main Road, Srirangapatna 571438",
      locality: "Srirangapatna",
      city: "Mandya",
      location: { lat: 12.4184, lng: 76.6947 },
      contactPhone: "+91 8236 000201",
      contactEmail: "bank.srp@example.com",
      hours: "08:00 – 20:00 (demo listing)",
      verificationStatus: "verified",
      clinicalPermissionsGranted: true,
      evidenceFileName: "demo-srp-licence.txt",
      verificationNotes: "Fictional verified demo unit in Srirangapatna.",
      verifiedBy: "usr_admin_pilot",
      verifiedAt: iso(-400),
      createdAt: iso(-420),
      updatedAt: iso(-6),
    },
    inst_kaveri_care: {
      id: "inst_kaveri_care",
      ownerUid: "usr_hosp_kaveri",
      type: "hospital",
      legalName: "Kaveri Care Hospital (Demo)",
      registrationNumber: "DEMO-KA-MDY-HP-004",
      representativeName: "Praveen K (Demo)",
      address: "V.V. Road, Ashok Nagar, Mandya 571401",
      locality: "Ashok Nagar",
      city: "Mandya",
      location: { lat: 12.5174, lng: 76.8998 },
      contactPhone: "+91 8232 000109",
      contactEmail: "pending.kaveri@example.com",
      hours: "24 hours (pending verification)",
      verificationStatus: "pending_verification",
      clinicalPermissionsGranted: false,
      evidenceFileName: "kaveri-registration-evidence.txt",
      evidenceStoragePath: "evidence/inst_kaveri_care/kaveri-registration-evidence.txt",
      createdAt: iso(-18),
      updatedAt: iso(-18),
    },
  };

  const bloodStock: Record<string, BloodStockEntry> = {};
  const stockSpec: Record<
    string,
    Partial<
      Record<
        (typeof BLOOD_GROUPS)[number],
        { a: number | null; r: number; i: number; offsetHrs: number }
      >
    >
  > = {
    inst_mandya_general: {
      "A+": { a: 5, r: 1, i: 3, offsetHrs: -1 },
      "A-": { a: 2, r: 0, i: 1, offsetHrs: -2 },
      "B+": { a: 8, r: 2, i: 4, offsetHrs: -1 },
      "B-": { a: null, r: 0, i: 0, offsetHrs: 0 }, // unreported
      "AB+": { a: 3, r: 0, i: 1, offsetHrs: -3 },
      "AB-": { a: 1, r: 0, i: 0, offsetHrs: -36 }, // outdated (>24h)
      "O+": { a: 6, r: 1, i: 5, offsetHrs: -1 },
      "O-": { a: 0, r: 0, i: 2, offsetHrs: -1 }, // unavailable (0)
    },
    inst_pes_hospital: {
      "A+": { a: 3, r: 1, i: 2, offsetHrs: -2 },
      "A-": { a: 0, r: 0, i: 1, offsetHrs: -2 },
      "B+": { a: 4, r: 1, i: 2, offsetHrs: -2 },
      "B-": { a: 1, r: 0, i: 0, offsetHrs: -3 },
      "AB+": { a: 2, r: 0, i: 0, offsetHrs: -4 },
      "AB-": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "O+": { a: 5, r: 2, i: 3, offsetHrs: -1 },
      "O-": { a: 2, r: 1, i: 1, offsetHrs: -2 },
    },
    inst_srirangapatna_centre: {
      "A+": { a: 2, r: 0, i: 1, offsetHrs: -5 },
      "A-": { a: 1, r: 0, i: 0, offsetHrs: -5 },
      "B+": { a: 3, r: 0, i: 2, offsetHrs: -5 },
      "B-": { a: 0, r: 0, i: 0, offsetHrs: -5 },
      "AB+": { a: 1, r: 0, i: 0, offsetHrs: -5 },
      "AB-": { a: 0, r: 0, i: 0, offsetHrs: -5 },
      "O+": { a: 4, r: 0, i: 2, offsetHrs: -5 },
      "O-": { a: 1, r: 0, i: 0, offsetHrs: -40 }, // outdated
    },
    inst_kaveri_care: {
      // Unverified institution — should never display as verified stock
      "A+": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "A-": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "B+": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "B-": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "AB+": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "AB-": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "O+": { a: null, r: 0, i: 0, offsetHrs: 0 },
      "O-": { a: null, r: 0, i: 0, offsetHrs: 0 },
    },
  };

  for (const [instId, groups] of Object.entries(stockSpec)) {
    const inst = institutions[instId]!;
    for (const bg of BLOOD_GROUPS) {
      const id = `${instId}_${bloodGroupKey(bg)}`;
      const entry = groups[bg] ?? { a: null, r: 0, i: 0, offsetHrs: 0 };
      bloodStock[id] = {
        id,
        institutionId: instId,
        bloodGroup: bg,
        availableUnits: entry.a,
        reservedUnits: entry.r,
        issuedUnits: entry.i,
        version: 1,
        updatedByUid: inst.ownerUid,
        updatedByName: inst.representativeName,
        lastUpdatedAt: entry.a === null ? null : iso(entry.offsetHrs),
      };
    }
  }

  const bloodRequests: Record<string, BloodRequest> = {
    "BC-REQ-2026-0001": {
      id: "BC-REQ-2026-0001",
      requesterUid: "usr_patient_asha",
      requesterName: "Asha Kumari",
      contactPhone: "+91 90000 10001",
      hospitalName: "PES Teaching Hospital Blood Unit (Demo)",
      hospitalInstitutionId: "inst_pes_hospital",
      locality: "PES College Road",
      location: { lat: 12.5276, lng: 76.8857 },
      bloodGroup: "O+",
      unitsRequested: 2,
      neededByDate: dateStr(1),
      urgency: "urgent",
      notes: "Scheduled orthopaedic procedure (fictional demo request).",
      status: "matching",
      currentRadiusKm: 5,
      escalationStage: 1,
      matchingStartedAt: iso(-0.05),
      expiresAt: iso(24),
      createdAt: iso(-0.05),
      updatedAt: iso(-0.05),
    },
    "BC-REQ-2026-0002": {
      id: "BC-REQ-2026-0002",
      requesterUid: "usr_patient_asha",
      requesterName: "Asha Kumari",
      contactPhone: "+91 90000 10001",
      hospitalName: "PES Teaching Hospital Blood Unit (Demo)",
      hospitalInstitutionId: "inst_pes_hospital",
      locality: "PES College Road",
      location: { lat: 12.5276, lng: 76.8857 },
      bloodGroup: "O+",
      unitsRequested: 2,
      neededByDate: dateStr(1),
      urgency: "urgent",
      notes: "Potential duplicate held for administrator review.",
      status: "pending_review",
      currentRadiusKm: 5,
      escalationStage: 1,
      expiresAt: iso(24),
      duplicateOfRequestId: "BC-REQ-2026-0001",
      flaggedReason:
        "Matches active request BC-REQ-2026-0001 for O+ at PES Teaching Hospital Blood Unit (Demo).",
      createdAt: iso(-0.02),
      updatedAt: iso(-0.02),
    },
  };

  const donorResponses: Record<string, DonorResponse> = {
    "BC-REQ-2026-0001_usr_donor_ananya": {
      id: "BC-REQ-2026-0001_usr_donor_ananya",
      requestId: "BC-REQ-2026-0001",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      donorBloodGroup: "O-",
      distanceKm: 3.9,
      radiusStageKm: 5,
      status: "invited",
      consentToShareContact: false,
      invitedAt: iso(-0.04),
    },
  };

  const screeningRecords: Record<string, ScreeningRecord> = {
    scr_ananya_1: {
      id: "scr_ananya_1",
      donorUid: "usr_donor_ananya",
      guidelineVersion: "PILOT-PRECHECK-V2.0-DRAFT",
      language: "en",
      answers: { age: "24", weightKg: "54", generalHealth: "yes" },
      outcome: "basic_criteria_satisfied",
      reasons: ["Preliminary draft criteria appeared satisfied (demo seed)."],
      nextStep: "Final screening takes place at the blood centre.",
      medicalOfficerApproved: false,
      createdAt: iso(-24),
    },
  };

  const donationRecords: Record<string, DonationRecord> = {
    don_demo_001: {
      id: "don_demo_001",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      donationDate: dateStr(-140),
      donationType: "whole_blood",
      facilityName: "Mandya District Blood Centre (Demo)",
      institutionId: "inst_mandya_general",
      location: "Subhash Nagar, Mandya",
      status: "verified",
      reviewedByUid: "usr_bank_mandya",
      reviewedByName: "Kavitha S (Demo)",
      reviewNotes: "Verified against demo blood centre register.",
      reviewedAt: iso(-3000),
      certificateId: "BC-CERT-2026-0001",
      createdAt: iso(-3360),
      updatedAt: iso(-3000),
    },
    don_demo_002: {
      id: "don_demo_002",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      donationDate: dateStr(-10),
      donationType: "platelets",
      facilityName: "PES Teaching Hospital Blood Unit (Demo)",
      institutionId: "inst_pes_hospital",
      location: "PES College Road, Mandya",
      status: "pending",
      createdAt: iso(-12),
      updatedAt: iso(-12),
    },
  };

  const certificates: Record<string, CertificateRecord> = {
    "BC-CERT-2026-0001": {
      id: "BC-CERT-2026-0001",
      donationRecordId: "don_demo_001",
      donorUid: "usr_donor_ananya",
      donorName: "Ananya Rao",
      facilityName: "Mandya District Blood Centre (Demo)",
      donationDate: dateStr(-140),
      status: "verified",
      issuedAt: iso(-3000),
    },
  };

  const verificationRecords: Record<string, VerificationRecord> = {
    ver_inst_mandya: {
      id: "ver_inst_mandya",
      entityType: "institution",
      entityId: "inst_mandya_general",
      action: "approved",
      reason: "Demo blood centre verification record.",
      reviewedByUid: "usr_admin_pilot",
      reviewedByName: "Pilot Administrator",
      createdAt: iso(-500),
    },
    ver_don_001: {
      id: "ver_don_001",
      entityType: "donation",
      entityId: "don_demo_001",
      action: "approved",
      reason: "Verified against demo blood centre register.",
      reviewedByUid: "usr_bank_mandya",
      reviewedByName: "Kavitha S (Demo)",
      createdAt: iso(-3000),
    },
  };

  const notifications: Record<string, NotificationRecord> = {
    notif_inv_1: {
      id: "notif_inv_1",
      userUid: "usr_donor_ananya",
      eventKey: "invite:BC-REQ-2026-0001:usr_donor_ananya",
      type: "donor_invitation",
      title: "Blood request invitation (O+)",
      body: "PES Teaching Hospital Blood Unit (Demo) needs 2 unit(s) of O+. Your contact details stay private unless you accept.",
      relatedRequestId: "BC-REQ-2026-0001",
      link: "/dashboard/donor",
      read: false,
      createdAt: iso(-0.04),
    },
    notif_cert_1: {
      id: "notif_cert_1",
      userUid: "usr_donor_ananya",
      eventKey: "cert:BC-CERT-2026-0001",
      type: "donation_verified",
      title: "You Made a Difference! Donation verified",
      body: "Your donation at Mandya District Blood Centre (Demo) is verified and certificate BC-CERT-2026-0001 is ready.",
      link: "/dashboard/donor",
      read: true,
      createdAt: iso(-3000),
    },
    notif_flag_1: {
      id: "notif_flag_1",
      userUid: "usr_admin_pilot",
      eventKey: "flagged:BC-REQ-2026-0002",
      type: "request_flagged",
      title: "Suspected duplicate request flagged",
      body: "BC-REQ-2026-0002 requires administrator review before donor matching begins.",
      relatedRequestId: "BC-REQ-2026-0002",
      link: "/dashboard/admin",
      read: false,
      createdAt: iso(-0.02),
    },
  };

  const reports: Record<string, ReportRecord> = {};

  const adminLogs: AdminLogRecord[] = [
    {
      id: "log_seed_1",
      actorUid: "usr_admin_pilot",
      actorName: "Pilot Administrator",
      actorRole: "admin",
      action: "institution.verified",
      targetType: "institution",
      targetId: "inst_mandya_general",
      details: "Initialized fictional demo verified blood centre.",
      createdAt: iso(-500),
    },
    {
      id: "log_seed_2",
      actorUid: "usr_bank_mandya",
      actorName: "Kavitha S (Demo)",
      actorRole: "blood_bank",
      action: "donation.verified",
      targetType: "donation_record",
      targetId: "don_demo_001",
      details: "Verified donation and issued certificate BC-CERT-2026-0001.",
      createdAt: iso(-3000),
    },
  ];

  const evidenceBlobs: Record<string, EvidenceBlob> = {
    "evidence/inst_kaveri_care/kaveri-registration-evidence.txt": {
      path: "evidence/inst_kaveri_care/kaveri-registration-evidence.txt",
      fileName: "kaveri-registration-evidence.txt",
      mimeType: "text/plain",
      size: 162,
      base64: Buffer.from(
        "FICTIONAL DEMO EVIDENCE\nInstitution: Kaveri Care Hospital (Demo)\nRegistration: DEMO-KA-MDY-HP-004\nSubmitted for administrator review in the pilot environment.\n",
        "utf8"
      ).toString("base64"),
      ownerUid: "usr_hosp_kaveri",
      entityType: "institution",
      createdAt: iso(-18),
    },
  };

  return {
    users,
    donorProfiles,
    patientProfiles,
    institutions,
    bloodStock,
    bloodRequests,
    donorResponses,
    screeningRecords,
    donationRecords,
    verificationRecords,
    certificates,
    notifications,
    reports,
    adminLogs,
    sessions: {},
    passwordResets: {},
    evidenceBlobs,
    counters: {
      requestSeq: 2,
      certSeq: 1,
    },
  };
}
