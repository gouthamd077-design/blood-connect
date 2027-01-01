import type {
  AdminLogRecord,
  BloodGroup,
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

export class ConflictError extends Error {
  status = 409;
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

export class NotFoundError extends Error {
  status = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export interface BloodConnectStore {
  // Users
  getUserByUid(uid: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;
  listUsers(): Promise<UserRecord[]>;
  saveUser(user: UserRecord): Promise<UserRecord>;

  // Sessions & Password resets
  createSession(session: SessionRecord): Promise<void>;
  getSession(tokenId: string): Promise<SessionRecord | null>;
  revokeSession(tokenId: string): Promise<void>;
  revokeUserSessions(uid: string): Promise<void>;
  savePasswordReset(record: PasswordResetRecord): Promise<void>;

  // Profiles
  getDonorProfile(uid: string): Promise<DonorProfile | null>;
  listDonorProfiles(): Promise<DonorProfile[]>;
  saveDonorProfile(profile: DonorProfile): Promise<DonorProfile>;

  getPatientProfile(uid: string): Promise<PatientProfile | null>;
  savePatientProfile(profile: PatientProfile): Promise<PatientProfile>;

  // Institutions
  getInstitution(id: string): Promise<InstitutionProfile | null>;
  getInstitutionByOwner(ownerUid: string): Promise<InstitutionProfile | null>;
  listInstitutions(): Promise<InstitutionProfile[]>;
  saveInstitution(inst: InstitutionProfile): Promise<InstitutionProfile>;

  // Blood Stock (with atomic optimistic version check)
  listStockByInstitution(institutionId: string): Promise<BloodStockEntry[]>;
  listAllStock(): Promise<BloodStockEntry[]>;
  updateStockAtomic(params: {
    institutionId: string;
    bloodGroup: BloodGroup;
    availableUnits: number | null;
    reservedUnits: number;
    issuedUnits: number;
    componentStocks?: import("../types").ComponentStockMap | null;
    expectedVersion: number;
    updatedByUid: string;
    updatedByName: string;
  }): Promise<BloodStockEntry>;

  // Blood Requests
  getBloodRequest(id: string): Promise<BloodRequest | null>;
  getBloodRequestByIdempotencyKey(
    requesterUid: string,
    idempotencyKey: string
  ): Promise<BloodRequest | null>;
  listBloodRequests(): Promise<BloodRequest[]>;
  saveBloodRequest(req: BloodRequest): Promise<BloodRequest>;

  // Donor Responses (unique per request + donor)
  getDonorResponse(
    requestId: string,
    donorUid: string
  ): Promise<DonorResponse | null>;
  listResponsesForRequest(requestId: string): Promise<DonorResponse[]>;
  listResponsesForDonor(donorUid: string): Promise<DonorResponse[]>;
  createDonorInvitationIfAbsent(response: DonorResponse): Promise<boolean>;
  saveDonorResponse(response: DonorResponse): Promise<DonorResponse>;

  // Screening
  listScreeningRecords(donorUid: string): Promise<ScreeningRecord[]>;
  saveScreeningRecord(record: ScreeningRecord): Promise<ScreeningRecord>;

  // Donations & Certificates
  getDonationRecord(id: string): Promise<DonationRecord | null>;
  listDonationRecords(): Promise<DonationRecord[]>;
  saveDonationRecord(record: DonationRecord): Promise<DonationRecord>;
  findDuplicateDonation(
    donorUid: string,
    donationDate: string,
    facilityName: string
  ): Promise<DonationRecord | null>;

  getCertificate(id: string): Promise<CertificateRecord | null>;
  getCertificateByDonation(donationRecordId: string): Promise<CertificateRecord | null>;
  listCertificatesForDonor(donorUid: string): Promise<CertificateRecord[]>;
  issueCertificateOnce(cert: CertificateRecord): Promise<CertificateRecord>;

  // Verification Records
  listVerificationRecords(entityId?: string): Promise<VerificationRecord[]>;
  saveVerificationRecord(record: VerificationRecord): Promise<VerificationRecord>;

  // Notifications (deduplicated per user + eventKey)
  listNotificationsForUser(uid: string): Promise<NotificationRecord[]>;
  createNotificationIfAbsent(notification: NotificationRecord): Promise<boolean>;
  markNotificationRead(uid: string, notificationId: string): Promise<void>;
  stopNotificationsForRequest(requestId: string): Promise<number>;

  // Reports & Admin Logs
  listReports(): Promise<ReportRecord[]>;
  saveReport(report: ReportRecord): Promise<ReportRecord>;
  listAdminLogs(limit?: number): Promise<AdminLogRecord[]>;
  appendAdminLog(log: AdminLogRecord): Promise<void>;

  // Private Evidence Storage
  saveEvidenceBlob(blob: EvidenceBlob): Promise<void>;
  getEvidenceBlob(path: string): Promise<EvidenceBlob | null>;
}
