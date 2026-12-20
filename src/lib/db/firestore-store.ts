import { bloodGroupKey } from "../domain/blood";
import { getAdminDb } from "../firebase/admin";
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
import { ConflictError, type BloodConnectStore } from "./types";

async function db() {
  const instance = await getAdminDb();
  if (!instance) {
    throw new Error("Firebase Admin Firestore is not configured.");
  }
  return instance;
}

export async function nextFirestoreSequence(
  name: "requestSeq" | "certSeq",
  prefix: string
): Promise<string> {
  const database = await db();
  const ref = database.collection("_counters").doc(name);
  const seq = await database.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data()?.value ?? 0) : 0;
    const next = current + 1;
    tx.set(ref, { value: next }, { merge: true });
    return next;
  });
  const year = new Date().getUTCFullYear();
  return `${prefix}-${year}-${String(seq).padStart(4, "0")}`;
}

export class FirestoreDataStore implements BloodConnectStore {
  async getUserByUid(uid: string): Promise<UserRecord | null> {
    const snap = await (await db()).collection("users").doc(uid).get();
    return snap.exists ? (snap.data() as UserRecord) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const snap = await (await db())
      .collection("users")
      .where("email", "==", email.trim().toLowerCase())
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0]!.data() as UserRecord);
  }

  async listUsers(): Promise<UserRecord[]> {
    const snap = await (await db()).collection("users").get();
    return snap.docs.map((d) => d.data() as UserRecord);
  }

  async saveUser(user: UserRecord): Promise<UserRecord> {
    await (await db())
      .collection("users")
      .doc(user.uid)
      .set({ ...user, email: user.email.trim().toLowerCase() });
    return user;
  }

  async createSession(session: SessionRecord): Promise<void> {
    await (await db()).collection("sessions").doc(session.tokenId).set(session);
  }

  async getSession(tokenId: string): Promise<SessionRecord | null> {
    const snap = await (await db()).collection("sessions").doc(tokenId).get();
    return snap.exists ? (snap.data() as SessionRecord) : null;
  }

  async revokeSession(tokenId: string): Promise<void> {
    await (await db())
      .collection("sessions")
      .doc(tokenId)
      .set({ revokedAt: new Date().toISOString() }, { merge: true });
  }

  async revokeUserSessions(uid: string): Promise<void> {
    const database = await db();
    const snap = await database
      .collection("sessions")
      .where("uid", "==", uid)
      .get();
    const batch = database.batch();
    const now = new Date().toISOString();
    for (const doc of snap.docs) {
      batch.set(doc.ref, { revokedAt: now }, { merge: true });
    }
    await batch.commit();
  }

  async savePasswordReset(record: PasswordResetRecord): Promise<void> {
    await (await db()).collection("passwordResets").doc(record.id).set(record);
  }

  async getDonorProfile(uid: string): Promise<DonorProfile | null> {
    const snap = await (await db()).collection("donorProfiles").doc(uid).get();
    return snap.exists ? (snap.data() as DonorProfile) : null;
  }

  async listDonorProfiles(): Promise<DonorProfile[]> {
    const snap = await (await db()).collection("donorProfiles").get();
    return snap.docs.map((d) => d.data() as DonorProfile);
  }

  async saveDonorProfile(profile: DonorProfile): Promise<DonorProfile> {
    await (await db()).collection("donorProfiles").doc(profile.uid).set(profile);
    return profile;
  }

  async getPatientProfile(uid: string): Promise<PatientProfile | null> {
    const snap = await (await db()).collection("patientProfiles").doc(uid).get();
    return snap.exists ? (snap.data() as PatientProfile) : null;
  }

  async savePatientProfile(profile: PatientProfile): Promise<PatientProfile> {
    await (await db()).collection("patientProfiles").doc(profile.uid).set(profile);
    return profile;
  }

  async getInstitution(id: string): Promise<InstitutionProfile | null> {
    const snap = await (await db()).collection("institutions").doc(id).get();
    return snap.exists ? (snap.data() as InstitutionProfile) : null;
  }

  async getInstitutionByOwner(
    ownerUid: string
  ): Promise<InstitutionProfile | null> {
    const snap = await (await db())
      .collection("institutions")
      .where("ownerUid", "==", ownerUid)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0]!.data() as InstitutionProfile);
  }

  async listInstitutions(): Promise<InstitutionProfile[]> {
    const snap = await (await db()).collection("institutions").get();
    return snap.docs.map((d) => d.data() as InstitutionProfile);
  }

  async saveInstitution(
    inst: InstitutionProfile
  ): Promise<InstitutionProfile> {
    await (await db()).collection("institutions").doc(inst.id).set(inst);
    return inst;
  }

  async listStockByInstitution(
    institutionId: string
  ): Promise<BloodStockEntry[]> {
    const snap = await (await db())
      .collection("bloodStock")
      .where("institutionId", "==", institutionId)
      .get();
    return snap.docs.map((d) => d.data() as BloodStockEntry);
  }

  async listAllStock(): Promise<BloodStockEntry[]> {
    const snap = await (await db()).collection("bloodStock").get();
    return snap.docs.map((d) => d.data() as BloodStockEntry);
  }

  async updateStockAtomic(params: {
    institutionId: string;
    bloodGroup: BloodGroup;
    availableUnits: number | null;
    reservedUnits: number;
    issuedUnits: number;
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
    const id = `${params.institutionId}_${bloodGroupKey(params.bloodGroup)}`;
    const database = await db();
    const ref = database.collection("bloodStock").doc(id);

    return database.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const currentVersion = snap.exists
        ? Number((snap.data() as BloodStockEntry).version ?? 0)
        : 0;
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
        version: currentVersion + 1,
        updatedByUid: params.updatedByUid,
        updatedByName: params.updatedByName,
        lastUpdatedAt:
          params.availableUnits === null ? null : new Date().toISOString(),
      };
      tx.set(ref, updated);
      return updated;
    });
  }

  async getBloodRequest(id: string): Promise<BloodRequest | null> {
    const snap = await (await db()).collection("bloodRequests").doc(id).get();
    return snap.exists ? (snap.data() as BloodRequest) : null;
  }

  async getBloodRequestByIdempotencyKey(
    requesterUid: string,
    idempotencyKey: string
  ): Promise<BloodRequest | null> {
    const snap = await (await db())
      .collection("bloodRequests")
      .where("requesterUid", "==", requesterUid)
      .where("idempotencyKey", "==", idempotencyKey)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0]!.data() as BloodRequest);
  }

  async listBloodRequests(): Promise<BloodRequest[]> {
    const snap = await (await db())
      .collection("bloodRequests")
      .orderBy("createdAt", "desc")
      .get();
    return snap.docs.map((d) => d.data() as BloodRequest);
  }

  async saveBloodRequest(req: BloodRequest): Promise<BloodRequest> {
    await (await db()).collection("bloodRequests").doc(req.id).set(req);
    return req;
  }

  async getDonorResponse(
    requestId: string,
    donorUid: string
  ): Promise<DonorResponse | null> {
    const snap = await (await db())
      .collection("donorResponses")
      .doc(`${requestId}_${donorUid}`)
      .get();
    return snap.exists ? (snap.data() as DonorResponse) : null;
  }

  async listResponsesForRequest(requestId: string): Promise<DonorResponse[]> {
    const snap = await (await db())
      .collection("donorResponses")
      .where("requestId", "==", requestId)
      .get();
    return snap.docs
      .map((d) => d.data() as DonorResponse)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  async listResponsesForDonor(donorUid: string): Promise<DonorResponse[]> {
    const snap = await (await db())
      .collection("donorResponses")
      .where("donorUid", "==", donorUid)
      .get();
    return snap.docs
      .map((d) => d.data() as DonorResponse)
      .sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  }

  async createDonorInvitationIfAbsent(
    response: DonorResponse
  ): Promise<boolean> {
    const id = `${response.requestId}_${response.donorUid}`;
    const database = await db();
    const ref = database.collection("donorResponses").doc(id);
    return database.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return false;
      tx.set(ref, { ...response, id });
      return true;
    });
  }

  async saveDonorResponse(response: DonorResponse): Promise<DonorResponse> {
    const id = `${response.requestId}_${response.donorUid}`;
    const record = { ...response, id };
    await (await db()).collection("donorResponses").doc(id).set(record);
    return record;
  }

  async listScreeningRecords(donorUid: string): Promise<ScreeningRecord[]> {
    const snap = await (await db())
      .collection("screeningRecords")
      .where("donorUid", "==", donorUid)
      .get();
    return snap.docs
      .map((d) => d.data() as ScreeningRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveScreeningRecord(record: ScreeningRecord): Promise<ScreeningRecord> {
    await (await db()).collection("screeningRecords").doc(record.id).set(record);
    return record;
  }

  async getDonationRecord(id: string): Promise<DonationRecord | null> {
    const snap = await (await db()).collection("donationRecords").doc(id).get();
    return snap.exists ? (snap.data() as DonationRecord) : null;
  }

  async listDonationRecords(): Promise<DonationRecord[]> {
    const snap = await (await db())
      .collection("donationRecords")
      .orderBy("createdAt", "desc")
      .get();
    return snap.docs.map((d) => d.data() as DonationRecord);
  }

  async saveDonationRecord(record: DonationRecord): Promise<DonationRecord> {
    await (await db()).collection("donationRecords").doc(record.id).set(record);
    return record;
  }

  async findDuplicateDonation(
    donorUid: string,
    donationDate: string,
    facilityName: string
  ): Promise<DonationRecord | null> {
    const snap = await (await db())
      .collection("donationRecords")
      .where("donorUid", "==", donorUid)
      .where("donationDate", "==", donationDate)
      .get();
    const norm = facilityName.trim().toLowerCase();
    for (const doc of snap.docs) {
      const rec = doc.data() as DonationRecord;
      if (rec.facilityName.trim().toLowerCase() === norm) return rec;
    }
    return null;
  }

  async getCertificate(id: string): Promise<CertificateRecord | null> {
    const snap = await (await db()).collection("certificates").doc(id).get();
    return snap.exists ? (snap.data() as CertificateRecord) : null;
  }

  async getCertificateByDonation(
    donationRecordId: string
  ): Promise<CertificateRecord | null> {
    const snap = await (await db())
      .collection("certificates")
      .where("donationRecordId", "==", donationRecordId)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0]!.data() as CertificateRecord);
  }

  async listCertificatesForDonor(
    donorUid: string
  ): Promise<CertificateRecord[]> {
    const snap = await (await db())
      .collection("certificates")
      .where("donorUid", "==", donorUid)
      .get();
    return snap.docs
      .map((d) => d.data() as CertificateRecord)
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  async issueCertificateOnce(
    cert: CertificateRecord
  ): Promise<CertificateRecord> {
    const existing = await this.getCertificateByDonation(cert.donationRecordId);
    if (existing) return existing;
    await (await db()).collection("certificates").doc(cert.id).set(cert);
    return cert;
  }

  async listVerificationRecords(
    entityId?: string
  ): Promise<VerificationRecord[]> {
    const database = await db();
    const query = entityId
      ? database.collection("verificationRecords").where("entityId", "==", entityId)
      : database.collection("verificationRecords");
    const snap = await query.get();
    return snap.docs
      .map((d) => d.data() as VerificationRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveVerificationRecord(
    record: VerificationRecord
  ): Promise<VerificationRecord> {
    await (await db()).collection("verificationRecords").doc(record.id).set(record);
    return record;
  }

  async listNotificationsForUser(uid: string): Promise<NotificationRecord[]> {
    const snap = await (await db())
      .collection("notifications")
      .where("userUid", "==", uid)
      .get();
    return snap.docs
      .map((d) => d.data() as NotificationRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createNotificationIfAbsent(
    notification: NotificationRecord
  ): Promise<boolean> {
    const safeKey = Buffer.from(
      `${notification.userUid}:${notification.eventKey}`,
      "utf8"
    ).toString("base64url");
    const database = await db();
    const ref = database.collection("notifications").doc(safeKey);
    return database.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return false;
      tx.set(ref, { ...notification, id: safeKey });
      return true;
    });
  }

  async markNotificationRead(
    uid: string,
    notificationId: string
  ): Promise<void> {
    const ref = (await db()).collection("notifications").doc(notificationId);
    const snap = await ref.get();
    if (snap.exists && (snap.data() as NotificationRecord).userUid === uid) {
      await ref.set({ read: true }, { merge: true });
    }
  }

  async stopNotificationsForRequest(requestId: string): Promise<number> {
    const database = await db();
    const snap = await database
      .collection("notifications")
      .where("relatedRequestId", "==", requestId)
      .get();
    if (snap.empty) return 0;
    const batch = database.batch();
    let count = 0;
    for (const doc of snap.docs) {
      const data = doc.data() as NotificationRecord;
      if (!data.stopped) {
        batch.set(doc.ref, { stopped: true }, { merge: true });
        count += 1;
      }
    }
    if (count > 0) await batch.commit();
    return count;
  }

  async listReports(): Promise<ReportRecord[]> {
    const snap = await (await db())
      .collection("reports")
      .orderBy("createdAt", "desc")
      .get();
    return snap.docs.map((d) => d.data() as ReportRecord);
  }

  async saveReport(report: ReportRecord): Promise<ReportRecord> {
    await (await db()).collection("reports").doc(report.id).set(report);
    return report;
  }

  async listAdminLogs(limit = 200): Promise<AdminLogRecord[]> {
    const snap = await (await db())
      .collection("adminLogs")
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();
    return snap.docs.map((d) => d.data() as AdminLogRecord);
  }

  async appendAdminLog(log: AdminLogRecord): Promise<void> {
    await (await db()).collection("adminLogs").doc(log.id).set(log);
  }

  async saveEvidenceBlob(blob: EvidenceBlob): Promise<void> {
    await (await db())
      .collection("_evidenceMeta")
      .doc(Buffer.from(blob.path).toString("base64url"))
      .set(blob);
  }

  async getEvidenceBlob(blobPath: string): Promise<EvidenceBlob | null> {
    const snap = await (await db())
      .collection("_evidenceMeta")
      .doc(Buffer.from(blobPath).toString("base64url"))
      .get();
    return snap.exists ? (snap.data() as EvidenceBlob) : null;
  }
}
