export type BloodGroup =
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "AB+"
  | "AB-"
  | "O+"
  | "O-";

export type UserRole =
  | "donor"
  | "patient"
  | "hospital"
  | "blood_bank"
  | "admin";

export type InstitutionVerificationStatus =
  | "pending_verification"
  | "verified"
  | "rejected"
  | "suspended";

export type BloodComponent =
  | "whole_blood"
  | "prbc"
  | "ffp"
  | "rdp"
  | "sdp"
  | "platelets"
  | "cryoprecipitate"
  | "other"
  | "not_sure";

export type ComponentStockMap = Partial<Record<BloodComponent, number | null>>;

export type RequestUrgency =
  | "routine"
  | "scheduled"
  | "urgent"
  | "emergency"
  | "critical";

export type RequestStatus =
  | "pending_hospital_verification"
  | "needs_info"
  | "rejected"
  | "pending_review"
  | "matching"
  | "in_progress"
  | "fulfilled"
  | "cancelled"
  | "expired";

export type ScreeningOutcome =
  | "basic_criteria_satisfied"
  | "possible_temporary_deferral"
  | "medical_review_required";

export type DonationType =
  | "whole_blood"
  | "platelets"
  | "plasma"
  | "double_red_cells";

export type DonationVerificationStatus =
  | "pending"
  | "verified"
  | "rejected"
  | "needs_info";

export type DonorResponseStatus =
  | "invited"
  | "accepted"
  | "on_the_way"
  | "declined"
  | "expired";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface UserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  phone?: string;
  passwordHash?: string; // Demo backend only; Firebase Auth manages hashes in production
  authProvider: "password" | "google";
  onboardingComplete: boolean;
  suspended?: boolean;
  suspendedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DonorProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  gender?: string;
  dateOfBirth?: string;
  age?: number;
  bloodGroup: BloodGroup;
  city: string;
  locality: string;
  location: GeoPoint;
  locationConsent: boolean;
  preferredContact: "phone" | "email" | "sms";
  photoUrl?: string;
  available: boolean;
  availabilityConfirmedAt?: string;
  availabilityExpiresAt?: string; // 24-hour pilot rule
  pausedByDonor: boolean;
  lastDonationDate?: string;
  lastDonationType?: DonationType;
  screeningStatus: ScreeningOutcome | "not_completed";
  screeningUpdatedAt?: string;
  notificationOptIn: boolean;
  pushEnabled: boolean;
  achievementsPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionProfile {
  id: string;
  ownerUid: string;
  type: "hospital" | "blood_bank";
  legalName: string;
  registrationNumber: string;
  representativeName: string;
  address: string;
  locality: string;
  city: string;
  location: GeoPoint;
  contactPhone: string;
  contactEmail: string;
  hours?: string;
  verificationStatus: InstitutionVerificationStatus;
  clinicalPermissionsGranted: boolean;
  evidenceFileName?: string;
  evidenceStoragePath?: string;
  verificationNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BloodStockEntry {
  id: string; // `${institutionId}_${groupKey}`
  institutionId: string;
  bloodGroup: BloodGroup;
  availableUnits: number | null; // null represents unreported
  reservedUnits: number;
  issuedUnits: number;
  componentStocks?: ComponentStockMap | null;
  version: number;
  updatedByUid: string;
  updatedByName: string;
  lastUpdatedAt: string | null;
}

export interface BloodRequest {
  id: string; // stable ID e.g. BC-REQ-2026-0001
  requesterUid: string;
  requesterName: string;
  patientName?: string;
  contactPhone: string;
  hospitalName: string;
  hospitalInstitutionId?: string;
  hospitalReferenceId?: string;
  locality: string;
  location: GeoPoint;
  bloodGroup: BloodGroup;
  bloodGroupUnknown?: boolean;
  bloodComponent?: BloodComponent;
  bloodComponentOther?: string;
  unitsRequested: number;
  neededByDate: string; // ISO date
  neededByTime?: string; // HH:MM optional
  urgency: RequestUrgency;
  notes?: string;
  supportingDocFileName?: string;
  supportingDocStoragePath?: string;
  status: RequestStatus;
  currentRadiusKm: number; // 5 -> 10 -> 25
  escalationStage: 1 | 2 | 3;
  customStage2Minutes?: number;
  customStage3Minutes?: number;
  hospitalVerifiedByUid?: string;
  hospitalVerifiedByName?: string;
  hospitalVerifiedAt?: string;
  hospitalVerificationNotes?: string;
  infoRequestMessage?: string;
  matchingStartedAt?: string;
  lastEscalatedAt?: string;
  expiresAt: string;
  duplicateOfRequestId?: string;
  flaggedReason?: string;
  flagReviewedBy?: string;
  flagReviewedAt?: string;
  flagDecisionNotes?: string;
  idempotencyKey?: string;
  fulfilledByInstitutionId?: string;
  closureNotes?: string;
  closedAt?: string;
  closedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DonationCamp {
  id: string;
  title: string;
  organizerName: string;
  institutionId?: string;
  venue: string;
  district: string;
  state: string;
  campDate: string;
  startTime: string;
  endTime: string;
  contactPhone?: string;
  registrationUrl?: string;
  notes?: string;
  verified: boolean;
  createdAt: string;
}

export interface DonorResponse {
  id: string; // `${requestId}_${donorUid}` enforcing 1 response per request and donor
  requestId: string;
  donorUid: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  distanceKm: number;
  radiusStageKm: number;
  status: DonorResponseStatus;
  consentToShareContact: boolean;
  sharedContactPhone?: string;
  sharedContactEmail?: string;
  sharedWithName?: string;
  invitedAt: string;
  respondedAt?: string;
  notes?: string;
}

export interface ScreeningRecord {
  id: string;
  donorUid?: string;
  sessionId?: string;
  guidelineVersion: string;
  language: "en" | "kn";
  answers: Record<string, string>;
  outcome: ScreeningOutcome;
  reasons: string[];
  nextStep: string;
  medicalOfficerApproved: boolean; // false until signed off by authorized MO
  createdAt: string;
}

export interface DonationRecord {
  id: string;
  donorUid: string;
  donorName: string;
  donationDate: string;
  donationType: DonationType;
  facilityName: string;
  institutionId?: string;
  location: string;
  evidenceFileName?: string;
  evidenceStoragePath?: string;
  status: DonationVerificationStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNotes?: string;
  reviewedAt?: string;
  certificateId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationRecord {
  id: string;
  entityType: "institution" | "donation" | "request";
  entityId: string;
  action: "approved" | "rejected" | "needs_info" | "suspended" | "reinstated";
  reason: string;
  evidencePath?: string;
  reviewedByUid: string;
  reviewedByName: string;
  createdAt: string;
}

export interface CertificateRecord {
  id: string; // unique cert ID e.g. BC-CERT-2026-0001
  donationRecordId: string;
  donorUid: string;
  donorName: string;
  facilityName: string;
  donationDate: string;
  status: "verified";
  issuedAt: string;
}

export interface NotificationRecord {
  id: string;
  userUid: string;
  eventKey: string; // ensures one alert per event
  type:
    | "donor_invitation"
    | "donor_accepted"
    | "request_flagged"
    | "request_approved"
    | "request_status"
    | "donation_verified"
    | "donation_update"
    | "institution_update"
    | "system";
  title: string;
  body: string;
  relatedRequestId?: string;
  link?: string;
  read: boolean;
  stopped?: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  type: "contact" | "abuse" | "duplicate_appeal" | "stock_issue";
  reporterUid?: string;
  reporterName: string;
  reporterEmail: string;
  subject: string;
  message: string;
  relatedEntityId?: string;
  status: "open" | "resolved";
  createdAt: string;
}

export interface AdminLogRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType:
    | "user"
    | "institution"
    | "blood_request"
    | "blood_stock"
    | "donation_record"
    | "certificate"
    | "report"
    | "system";
  targetId: string;
  details: string;
  createdAt: string;
}

export interface SessionRecord {
  tokenId: string;
  uid: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface PasswordResetRecord {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface EvidenceBlob {
  path: string;
  fileName: string;
  mimeType: string;
  size: number;
  base64: string;
  ownerUid: string;
  entityType: "institution" | "donation";
  createdAt: string;
}

export interface PublicStockResult {
  institutionId: string;
  institutionName: string;
  type: "hospital" | "blood_bank";
  locality: string;
  city?: string;
  district?: string;
  state?: string;
  address: string;
  pincode?: string;
  contactPhone: string;
  helpline?: string;
  email?: string;
  website?: string;
  categoryLabel?: string;
  hours?: string;
  location: GeoPoint;
  distanceKm: number;
  verified: boolean;
  dataSource?: "demo" | "partner" | "ogd_sep_2015";
  locationPrecision?: "source" | "district_approx" | "none";
  allGroupsSummary?: boolean;
  bloodGroup: BloodGroup;
  availableUnits: number | null;
  reservedUnits: number;
  issuedUnits: number;
  componentStocks?: ComponentStockMap | null;
  lastUpdatedAt: string | null;
  freshnessState:
    | "available"
    | "unavailable"
    | "outdated"
    | "unreported"
    | "unverified";
}

export interface PublicDonorResult {
  id: string; // HMAC-hashed public id (never raw UID)
  displayName: string; // First name + last initial for real donors
  bloodGroup: BloodGroup;
  locality: string; // Approximate area only
  approxLocation: GeoPoint; // HMAC-offset for real donors; never exact residential GPS
  distanceKm: number;
  availabilityState: "available_now" | "confirmation_required" | "unavailable";
  lastConfirmedAt: string | null;
  donationPreference: string;
  lastDonationDate: string | null;
  isDemoData: boolean;
  demoPhone?: string; // Strictly for fictional demo donors only
}

export interface SessionUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  onboardingComplete: boolean;
  suspended?: boolean;
  institutionStatus?: InstitutionVerificationStatus;
  clinicalPermissionsGranted?: boolean;
}
