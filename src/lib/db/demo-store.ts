import fs from "fs";
import path from "path";
import os from "os";
import { bloodGroupKey } from "../domain/blood";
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
import { buildDemoSeed, type DemoDatabaseState } from "./demo-seed";
import { ConflictError, type BloodConnectStore } from "./types";

function resolveDemoFilePath(): string {
  if (process.env.DEMO_STORE_PATH) return process.env.DEMO_STORE_PATH;
  // On Vercel serverless, project root is read-only; /tmp is writable per instance.
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "bloodconnect-demo-db.json");
  }
  return path.join(process.cwd(), ".data", "bloodconnect-demo-db.json");
}

declare global {
  var __bcDemoState: DemoDatabaseState | undefined;
}

function loadState(): DemoDatabaseState {
  if (globalThis.__bcDemoState) return globalThis.__bcDemoState;
  const filePath = resolveDemoFilePath();
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8");
      const parsed = JSON.parse(raw) as DemoDatabaseState;
      if (parsed && parsed.users && parsed.institutions) {
        globalThis.__bcDemoState = parsed;
        return parsed;
      }
    }
  } catch {
    // Fall through to clean seed
  }
  const seeded = buildDemoSeed();
  globalThis.__bcDemoState = seeded;
  persistState(seeded);
  return seeded;
}

function persistState(state: DemoDatabaseState): void {
  const filePath = resolveDemoFilePath();
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // In restricted read-only environments, keep in-memory state cleanly
  }
}

export function resetDemoStateForTests(customSeed?: DemoDatabaseState): void {
  const next = customSeed ?? buildDemoSeed();
  globalThis.__bcDemoState = next;
  persistState(next);
}

export function nextDemoRequestId(): string {
  const s = loadState();
  s.counters.requestSeq += 1;
  persistState(s);
  const year = new Date().getUTCFullYear();
  return `BC-REQ-${year}-${String(s.counters.requestSeq).padStart(4, "0")}`;
}

export function nextDemoCertificateId(): string {
  const s = loadState();
  s.counters.certSeq += 1;
  persistState(s);
  const year = new Date().getUTCFullYear();
  return `BC-CERT-${year}-${String(s.counters.certSeq).padStart(4, "0")}`;
}

export class DemoDataStore implements BloodConnectStore {
  async getUserByUid(uid: string): Promise<UserRecord | null> {
    const s = loadState();
    return s.users[uid] ? { ...s.users[uid]! } : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const s = loadState();
    const norm = email.trim().toLowerCase();
    const found = Object.values(s.users).find(
      (u) => u.email.trim().toLowerCase() === norm
    );
    return found ? { ...found } : null;
  }

  async listUsers(): Promise<UserRecord[]> {
    return Object.values(loadState().users).map((u) => ({ ...u }));
  }

  async saveUser(user: UserRecord): Promise<UserRecord> {
    const s = loadState();
    s.users[user.uid] = { ...user };
    persistState(s);
    return { ...user };
  }

  async createSession(session: SessionRecord): Promise<void> {
    const s = loadState();
    s.sessions[session.tokenId] = { ...session };
    persistState(s);
  }

  async getSession(tokenId: string): Promise<SessionRecord | null> {
    const s = loadState();
    return s.sessions[tokenId] ? { ...s.sessions[tokenId]! } : null;
  }

  async revokeSession(tokenId: string): Promise<void> {
    const s = loadState();
    if (s.sessions[tokenId]) {
      s.sessions[tokenId]!.revokedAt = new Date().toISOString();
      persistState(s);
    }
  }

  async revokeUserSessions(uid: string): Promise<void> {
    const s = loadState();
    const now = new Date().toISOString();
    for (const sess of Object.values(s.sessions)) {
      if (sess.uid === uid && !sess.revokedAt) {
        sess.revokedAt = now;
      }
    }
    persistState(s);
  }

  async savePasswordReset(record: PasswordResetRecord): Promise<void> {
    const s = loadState();
    s.passwordResets[record.id] = { ...record };
    persistState(s);
  }

  async getDonorProfile(uid: string): Promise<DonorProfile | null> {
    const s = loadState();
    return s.donorProfiles[uid] ? { ...s.donorProfiles[uid]! } : null;
  }

  async listDonorProfiles(): Promise<DonorProfile[]> {
    return Object.values(loadState().donorProfiles).map((p) => ({ ...p }));
  }

  async saveDonorProfile(profile: DonorProfile): Promise<DonorProfile> {
    const s = loadState();
    s.donorProfiles[profile.uid] = { ...profile };
    persistState(s);
    return { ...profile };
  }

  async getPatientProfile(uid: string): Promise<PatientProfile | null> {
    const s = loadState();
    return s.patientProfiles[uid] ? { ...s.patientProfiles[uid]! } : null;
  }

  async savePatientProfile(profile: PatientProfile): Promise<PatientProfile> {
    const s = loadState();
    s.patientProfiles[profile.uid] = { ...profile };
    persistState(s);
    return { ...profile };
  }

  async getInstitution(id: string): Promise<InstitutionProfile | null> {
    const s = loadState();
    return s.institutions[id] ? { ...s.institutions[id]! } : null;
  }

  async getInstitutionByOwner(
    ownerUid: string
  ): Promise<InstitutionProfile | null> {
    const found = Object.values(loadState().institutions).find(
      (i) => i.ownerUid === ownerUid
    );
    return found ? { ...found } : null;
  }

  async listInstitutions(): Promise<InstitutionProfile[]> {
    return Object.values(loadState().institutions).map((i) => ({ ...i }));
  }

  async saveInstitution(
    inst: InstitutionProfile
  ): Promise<InstitutionProfile> {
    const s = loadState();
    s.institutions[inst.id] = { ...inst };
    persistState(s);
    return { ...inst };
  }

  async listStockByInstitution(
    institutionId: string
  ): Promise<BloodStockEntry[]> {
    return Object.values(loadState().bloodStock)
      .filter((e) => e.institutionId === institutionId)
      .map((e) => ({ ...e }));
  }

  async listAllStock(): Promise<BloodStockEntry[]> {
    return Object.values(loadState().bloodStock).map((e) => ({ ...e }));
  }

  async updateStockAtomic(params: {
    institutionId: string;
    bloodGroup: BloodGroup;
    availableUnits: number | null;
    reservedUnits: number;
    issuedUnits: number;
    componentStocks?: import("../types").ComponentStockMap | null;
    expectedVersion: number;
    updatedByUid: string;
    updatedByName: string;
  }): Promise<BloodStockEntry> {
    if (
      (params.availableUnits !== null && params.availableUnits < 0) ||
      params.reservedUnits < 0 ||
      params.issuedUnits < 0
    ) {
      throw new Error("Stock unit counts cannot be negative.");
    }
    const s = loadState();
    const id = `${params.institutionId}_${bloodGroupKey(params.bloodGroup)}`;
    const existing = s.bloodStock[id];
    const currentVersion = existing ? existing.version : 0;

    if (currentVersion !== params.expectedVersion) {
      throw new ConflictError(
        `This stock row was updated by someone else (expected version ${params.expectedVersion}, current ${currentVersion}). Refresh and try again.`
      );
    }

    const updated: BloodStockEntry = {
      id,
      institutionId: params.institutionId,
      bloodGroup: params.bloodGroup,
      availableUnits: params.availableUnits,
      reservedUnits: params.reservedUnits,
      issuedUnits: params.issuedUnits,
      componentStocks:
        params.componentStocks !== undefined
          ? params.componentStocks
          : existing?.componentStocks ?? null,
      version: currentVersion + 1,
      updatedByUid: params.updatedByUid,
      updatedByName: params.updatedByName,
      lastUpdatedAt:
        params.availableUnits === null ? null : new Date().toISOString(),
    };

    s.bloodStock[id] = updated;
    persistState(s);
    return { ...updated };
  }

  async getBloodRequest(id: string): Promise<BloodRequest | null> {
    const s = loadState();
    return s.bloodRequests[id] ? { ...s.bloodRequests[id]! } : null;
  }

  async getBloodRequestByIdempotencyKey(
    requesterUid: string,
    idempotencyKey: string
  ): Promise<BloodRequest | null> {
    const found = Object.values(loadState().bloodRequests).find(
      (r) =>
        r.requesterUid === requesterUid &&
        r.idempotencyKey &&
        r.idempotencyKey === idempotencyKey
    );
    return found ? { ...found } : null;
  }

  async listBloodRequests(): Promise<BloodRequest[]> {
    return Object.values(loadState().bloodRequests)
      .map((r) => ({ ...r }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveBloodRequest(req: BloodRequest): Promise<BloodRequest> {
    const s = loadState();
    s.bloodRequests[req.id] = { ...req };
    persistState(s);
    return { ...req };
  }

  async getDonorResponse(
    requestId: string,
    donorUid: string
  ): Promise<DonorResponse | null> {
    const id = `${requestId}_${donorUid}`;
    const s = loadState();
    return s.donorResponses[id] ? { ...s.donorResponses[id]! } : null;
  }

  async listResponsesForRequest(requestId: string): Promise<DonorResponse[]> {
    return Object.values(loadState().donorResponses)
      .filter((r) => r.requestId === requestId)
      .map((r) => ({ ...r }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  async listResponsesForDonor(donorUid: string): Promise<DonorResponse[]> {
    return Object.values(loadState().donorResponses)
      .filter((r) => r.donorUid === donorUid)
      .map((r) => ({ ...r }))
      .sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  }

  async createDonorInvitationIfAbsent(
    response: DonorResponse
  ): Promise<boolean> {
    const s = loadState();
    const id = `${response.requestId}_${response.donorUid}`;
    if (s.donorResponses[id]) return false;
    s.donorResponses[id] = { ...response, id };
    persistState(s);
    return true;
  }

  async saveDonorResponse(response: DonorResponse): Promise<DonorResponse> {
    const s = loadState();
    const id = `${response.requestId}_${response.donorUid}`;
    s.donorResponses[id] = { ...response, id };
    persistState(s);
    return { ...s.donorResponses[id]! };
  }

  async listScreeningRecords(donorUid: string): Promise<ScreeningRecord[]> {
    return Object.values(loadState().screeningRecords)
      .filter((r) => r.donorUid === donorUid)
      .map((r) => ({ ...r }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveScreeningRecord(record: ScreeningRecord): Promise<ScreeningRecord> {
    const s = loadState();
    s.screeningRecords[record.id] = { ...record };
    persistState(s);
    return { ...record };
  }

  async getDonationRecord(id: string): Promise<DonationRecord | null> {
    const s = loadState();
    return s.donationRecords[id] ? { ...s.donationRecords[id]! } : null;
  }

  async listDonationRecords(): Promise<DonationRecord[]> {
    return Object.values(loadState().donationRecords)
      .map((d) => ({ ...d }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveDonationRecord(record: DonationRecord): Promise<DonationRecord> {
    const s = loadState();
    s.donationRecords[record.id] = { ...record };
    persistState(s);
    return { ...record };
  }

  async findDuplicateDonation(
    donorUid: string,
    donationDate: string,
    facilityName: string
  ): Promise<DonationRecord | null> {
    const normFac = facilityName.trim().toLowerCase();
    const found = Object.values(loadState().donationRecords).find(
      (d) =>
        d.donorUid === donorUid &&
        d.donationDate === donationDate &&
        d.facilityName.trim().toLowerCase() === normFac
    );
    return found ? { ...found } : null;
  }

  async getCertificate(id: string): Promise<CertificateRecord | null> {
    const s = loadState();
    return s.certificates[id] ? { ...s.certificates[id]! } : null;
  }

  async getCertificateByDonation(
    donationRecordId: string
  ): Promise<CertificateRecord | null> {
    const found = Object.values(loadState().certificates).find(
      (c) => c.donationRecordId === donationRecordId
    );
    return found ? { ...found } : null;
  }

  async listCertificatesForDonor(
    donorUid: string
  ): Promise<CertificateRecord[]> {
    return Object.values(loadState().certificates)
      .filter((c) => c.donorUid === donorUid)
      .map((c) => ({ ...c }))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  async issueCertificateOnce(
    cert: CertificateRecord
  ): Promise<CertificateRecord> {
    const s = loadState();
    const existing = Object.values(s.certificates).find(
      (c) => c.donationRecordId === cert.donationRecordId
    );
    if (existing) return { ...existing };
    s.certificates[cert.id] = { ...cert };
    persistState(s);
    return { ...cert };
  }

  async listVerificationRecords(
    entityId?: string
  ): Promise<VerificationRecord[]> {
    const all = Object.values(loadState().verificationRecords);
    return (entityId ? all.filter((v) => v.entityId === entityId) : all)
      .map((v) => ({ ...v }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveVerificationRecord(
    record: VerificationRecord
  ): Promise<VerificationRecord> {
    const s = loadState();
    s.verificationRecords[record.id] = { ...record };
    persistState(s);
    return { ...record };
  }

  async listNotificationsForUser(uid: string): Promise<NotificationRecord[]> {
    return Object.values(loadState().notifications)
      .filter((n) => n.userUid === uid)
      .map((n) => ({ ...n }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createNotificationIfAbsent(
    notification: NotificationRecord
  ): Promise<boolean> {
    const s = loadState();
    const exists = Object.values(s.notifications).some(
      (n) =>
        n.userUid === notification.userUid &&
        n.eventKey === notification.eventKey
    );
    if (exists) return false;
    s.notifications[notification.id] = { ...notification };
    persistState(s);
    return true;
  }

  async markNotificationRead(
    uid: string,
    notificationId: string
  ): Promise<void> {
    const s = loadState();
    const n = s.notifications[notificationId];
    if (n && n.userUid === uid) {
      n.read = true;
      persistState(s);
    }
  }

  async stopNotificationsForRequest(requestId: string): Promise<number> {
    const s = loadState();
    let count = 0;
    for (const n of Object.values(s.notifications)) {
      if (n.relatedRequestId === requestId && !n.stopped) {
        n.stopped = true;
        count += 1;
      }
    }
    if (count > 0) persistState(s);
    return count;
  }

  async listReports(): Promise<ReportRecord[]> {
    return Object.values(loadState().reports)
      .map((r) => ({ ...r }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveReport(report: ReportRecord): Promise<ReportRecord> {
    const s = loadState();
    s.reports[report.id] = { ...report };
    persistState(s);
    return { ...report };
  }

  async listAdminLogs(limit = 200): Promise<AdminLogRecord[]> {
    return loadState()
      .adminLogs.slice(0, limit)
      .map((l) => ({ ...l }));
  }

  async appendAdminLog(log: AdminLogRecord): Promise<void> {
    const s = loadState();
    s.adminLogs.unshift({ ...log });
    if (s.adminLogs.length > 1000) s.adminLogs.length = 1000;
    persistState(s);
  }

  async saveEvidenceBlob(blob: EvidenceBlob): Promise<void> {
    const s = loadState();
    s.evidenceBlobs[blob.path] = { ...blob };
    persistState(s);
  }

  async getEvidenceBlob(blobPath: string): Promise<EvidenceBlob | null> {
    const s = loadState();
    return s.evidenceBlobs[blobPath] ? { ...s.evidenceBlobs[blobPath]! } : null;
  }
}
