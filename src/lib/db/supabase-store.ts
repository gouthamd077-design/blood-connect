import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
import { ConflictError, type BloodConnectStore } from "./types";

let cachedClient: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase admin client is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-only)."
    );
  }
  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedClient;
}

export async function nextSupabaseSequence(
  seqName: "request_seq" | "cert_seq",
  prefix: string
): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc("bc_next_sequence", {
    seq_name: seqName,
  });
  if (error || data == null) {
    throw new Error(`Failed to allocate sequence ${seqName}: ${error?.message}`);
  }
  const year = new Date().getUTCFullYear();
  return `${prefix}-${year}-${String(data).padStart(4, "0")}`;
}

function throwIfError(error: { message: string } | null, context: string) {
  if (error) throw new Error(`Supabase ${context}: ${error.message}`);
}

export class SupabaseDataStore implements BloodConnectStore {
  private sb() {
    return getSupabaseAdmin();
  }

  // ---- Users ----
  async getUserByUid(uid: string): Promise<UserRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_users")
      .select("*")
      .eq("uid", uid)
      .maybeSingle();
    throwIfError(error, "getUserByUid");
    return data ? mapUser(data) : null;
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_users")
      .select("*")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();
    throwIfError(error, "getUserByEmail");
    return data ? mapUser(data) : null;
  }

  async listUsers(): Promise<UserRecord[]> {
    const { data, error } = await this.sb().from("bc_users").select("*");
    throwIfError(error, "listUsers");
    return (data ?? []).map(mapUser);
  }

  async saveUser(user: UserRecord): Promise<UserRecord> {
    const row = {
      uid: user.uid,
      email: user.email.trim().toLowerCase(),
      display_name: user.displayName,
      role: user.role,
      phone: user.phone ?? null,
      password_hash: user.passwordHash ?? null,
      auth_provider: user.authProvider,
      onboarding_complete: user.onboardingComplete,
      suspended: Boolean(user.suspended),
      suspended_reason: user.suspendedReason ?? null,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    };
    const { error } = await this.sb().from("bc_users").upsert(row);
    throwIfError(error, "saveUser");
    return user;
  }

  // ---- Sessions & Password Resets ----
  async createSession(session: SessionRecord): Promise<void> {
    const { error } = await this.sb().from("bc_sessions").insert({
      token_id: session.tokenId,
      uid: session.uid,
      created_at: session.createdAt,
      expires_at: session.expiresAt,
      revoked_at: session.revokedAt ?? null,
    });
    throwIfError(error, "createSession");
  }

  async getSession(tokenId: string): Promise<SessionRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_sessions")
      .select("*")
      .eq("token_id", tokenId)
      .maybeSingle();
    throwIfError(error, "getSession");
    if (!data) return null;
    return {
      tokenId: data.token_id,
      uid: data.uid,
      createdAt: data.created_at,
      expiresAt: data.expires_at,
      revokedAt: data.revoked_at ?? undefined,
    };
  }

  async revokeSession(tokenId: string): Promise<void> {
    const { error } = await this.sb()
      .from("bc_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_id", tokenId);
    throwIfError(error, "revokeSession");
  }

  async revokeUserSessions(uid: string): Promise<void> {
    const { error } = await this.sb()
      .from("bc_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("uid", uid)
      .is("revoked_at", null);
    throwIfError(error, "revokeUserSessions");
  }

  async savePasswordReset(record: PasswordResetRecord): Promise<void> {
    const { error } = await this.sb().from("bc_password_resets").upsert({
      id: record.id,
      email: record.email.toLowerCase(),
      token_hash: record.tokenHash,
      expires_at: record.expiresAt,
      used_at: record.usedAt ?? null,
      created_at: record.createdAt,
    });
    throwIfError(error, "savePasswordReset");
  }

  // ---- Profiles ----
  async getDonorProfile(uid: string): Promise<DonorProfile | null> {
    const { data, error } = await this.sb()
      .from("bc_donor_profiles")
      .select("*")
      .eq("uid", uid)
      .maybeSingle();
    throwIfError(error, "getDonorProfile");
    return data ? mapDonor(data) : null;
  }

  async listDonorProfiles(): Promise<DonorProfile[]> {
    const { data, error } = await this.sb().from("bc_donor_profiles").select("*");
    throwIfError(error, "listDonorProfiles");
    return (data ?? []).map(mapDonor);
  }

  async saveDonorProfile(p: DonorProfile): Promise<DonorProfile> {
    const { error } = await this.sb().from("bc_donor_profiles").upsert({
      uid: p.uid,
      name: p.name,
      email: p.email,
      phone: p.phone,
      date_of_birth: p.dateOfBirth ?? null,
      age: p.age ?? null,
      gender: p.gender ?? null,
      blood_group: p.bloodGroup,
      city: p.city,
      locality: p.locality,
      lat: p.location.lat,
      lng: p.location.lng,
      location_consent: p.locationConsent,
      preferred_contact: p.preferredContact,
      photo_url: p.photoUrl ?? null,
      available: p.available,
      availability_confirmed_at: p.availabilityConfirmedAt ?? null,
      availability_expires_at: p.availabilityExpiresAt ?? null,
      paused_by_donor: p.pausedByDonor,
      last_donation_date: p.lastDonationDate ?? null,
      last_donation_type: p.lastDonationType ?? null,
      screening_status: p.screeningStatus,
      screening_updated_at: p.screeningUpdatedAt ?? null,
      notification_opt_in: p.notificationOptIn,
      push_enabled: p.pushEnabled,
      achievements_public: p.achievementsPublic,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    });
    throwIfError(error, "saveDonorProfile");
    return p;
  }

  async getPatientProfile(uid: string): Promise<PatientProfile | null> {
    const { data, error } = await this.sb()
      .from("bc_patient_profiles")
      .select("*")
      .eq("uid", uid)
      .maybeSingle();
    throwIfError(error, "getPatientProfile");
    if (!data) return null;
    return {
      uid: data.uid,
      name: data.name,
      email: data.email,
      phone: data.phone,
      city: data.city,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async savePatientProfile(p: PatientProfile): Promise<PatientProfile> {
    const { error } = await this.sb().from("bc_patient_profiles").upsert({
      uid: p.uid,
      name: p.name,
      email: p.email,
      phone: p.phone,
      city: p.city,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    });
    throwIfError(error, "savePatientProfile");
    return p;
  }

  // ---- Institutions ----
  async getInstitution(id: string): Promise<InstitutionProfile | null> {
    const { data, error } = await this.sb()
      .from("bc_institutions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error, "getInstitution");
    return data ? mapInstitution(data) : null;
  }

  async getInstitutionByOwner(
    ownerUid: string
  ): Promise<InstitutionProfile | null> {
    const { data, error } = await this.sb()
      .from("bc_institutions")
      .select("*")
      .eq("owner_uid", ownerUid)
      .maybeSingle();
    throwIfError(error, "getInstitutionByOwner");
    return data ? mapInstitution(data) : null;
  }

  async listInstitutions(): Promise<InstitutionProfile[]> {
    const { data, error } = await this.sb().from("bc_institutions").select("*");
    throwIfError(error, "listInstitutions");
    return (data ?? []).map(mapInstitution);
  }

  async saveInstitution(inst: InstitutionProfile): Promise<InstitutionProfile> {
    const { error } = await this.sb().from("bc_institutions").upsert({
      id: inst.id,
      owner_uid: inst.ownerUid,
      type: inst.type,
      legal_name: inst.legalName,
      registration_number: inst.registrationNumber,
      representative_name: inst.representativeName,
      address: inst.address,
      locality: inst.locality,
      city: inst.city,
      lat: inst.location.lat,
      lng: inst.location.lng,
      contact_phone: inst.contactPhone,
      contact_email: inst.contactEmail,
      hours: inst.hours ?? null,
      verification_status: inst.verificationStatus,
      clinical_permissions_granted: inst.clinicalPermissionsGranted,
      evidence_file_name: inst.evidenceFileName ?? null,
      evidence_storage_path: inst.evidenceStoragePath ?? null,
      verification_notes: inst.verificationNotes ?? null,
      verified_by: inst.verifiedBy ?? null,
      verified_at: inst.verifiedAt ?? null,
      created_at: inst.createdAt,
      updated_at: inst.updatedAt,
    });
    throwIfError(error, "saveInstitution");
    return inst;
  }

  // ---- Blood Stock (atomic optimistic locking) ----
  async listStockByInstitution(
    institutionId: string
  ): Promise<BloodStockEntry[]> {
    const { data, error } = await this.sb()
      .from("bc_blood_stock")
      .select("*")
      .eq("institution_id", institutionId);
    throwIfError(error, "listStockByInstitution");
    return (data ?? []).map(mapStock);
  }

  async listAllStock(): Promise<BloodStockEntry[]> {
    const { data, error } = await this.sb().from("bc_blood_stock").select("*");
    throwIfError(error, "listAllStock");
    return (data ?? []).map(mapStock);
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
    const id = `${params.institutionId}_${bloodGroupKey(params.bloodGroup)}`;
    const nowIso = params.availableUnits === null ? null : new Date().toISOString();

    if (params.expectedVersion === 0) {
      const { data, error } = await this.sb()
        .from("bc_blood_stock")
        .insert({
          id,
          institution_id: params.institutionId,
          blood_group: params.bloodGroup,
          available_units: params.availableUnits,
          reserved_units: params.reservedUnits,
          issued_units: params.issuedUnits,
          component_stocks: params.componentStocks ?? null,
          version: 1,
          updated_by_uid: params.updatedByUid,
          updated_by_name: params.updatedByName,
          last_updated_at: nowIso,
        })
        .select("*")
        .single();
      if (error) {
        if (error.code === "23505") {
          throw new ConflictError(
            "This stock row already exists. Refresh and try again."
          );
        }
        throwIfError(error, "insertStockAtomic");
      }
      return mapStock(data);
    }

    const patch: Record<string, unknown> = {
      available_units: params.availableUnits,
      reserved_units: params.reservedUnits,
      issued_units: params.issuedUnits,
      version: params.expectedVersion + 1,
      updated_by_uid: params.updatedByUid,
      updated_by_name: params.updatedByName,
      last_updated_at: nowIso,
    };
    if (params.componentStocks !== undefined) {
      patch.component_stocks = params.componentStocks;
    }

    const { data, error } = await this.sb()
      .from("bc_blood_stock")
      .update(patch)
      .eq("id", id)
      .eq("version", params.expectedVersion)
      .select("*")
      .maybeSingle();
    throwIfError(error, "updateStockAtomic");
    if (!data) {
      throw new ConflictError(
        `This stock row was updated by someone else (expected version ${params.expectedVersion}). Refresh and try again.`
      );
    }
    return mapStock(data);
  }

  // ---- Blood Requests ----
  async getBloodRequest(id: string): Promise<BloodRequest | null> {
    const { data, error } = await this.sb()
      .from("bc_blood_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error, "getBloodRequest");
    return data ? mapRequest(data) : null;
  }

  async getBloodRequestByIdempotencyKey(
    requesterUid: string,
    idempotencyKey: string
  ): Promise<BloodRequest | null> {
    const { data, error } = await this.sb()
      .from("bc_blood_requests")
      .select("*")
      .eq("requester_uid", requesterUid)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    throwIfError(error, "getBloodRequestByIdempotencyKey");
    return data ? mapRequest(data) : null;
  }

  async listBloodRequests(): Promise<BloodRequest[]> {
    const { data, error } = await this.sb()
      .from("bc_blood_requests")
      .select("*")
      .order("created_at", { ascending: false });
    throwIfError(error, "listBloodRequests");
    return (data ?? []).map(mapRequest);
  }

  async saveBloodRequest(r: BloodRequest): Promise<BloodRequest> {
    const { error } = await this.sb().from("bc_blood_requests").upsert({
      id: r.id,
      requester_uid: r.requesterUid,
      requester_name: r.requesterName,
      patient_name: r.patientName ?? null,
      contact_phone: r.contactPhone,
      hospital_name: r.hospitalName,
      hospital_institution_id: r.hospitalInstitutionId ?? null,
      hospital_reference_id: r.hospitalReferenceId ?? null,
      locality: r.locality,
      lat: r.location.lat,
      lng: r.location.lng,
      blood_group: r.bloodGroup,
      blood_group_unknown: Boolean(r.bloodGroupUnknown),
      blood_component: r.bloodComponent ?? "whole_blood",
      blood_component_other: r.bloodComponentOther ?? null,
      units_requested: r.unitsRequested,
      needed_by_date: r.neededByDate,
      needed_by_time: r.neededByTime ?? null,
      urgency: r.urgency,
      notes: r.notes ?? null,
      supporting_doc_file_name: r.supportingDocFileName ?? null,
      supporting_doc_storage_path: r.supportingDocStoragePath ?? null,
      status: r.status,
      current_radius_km: r.currentRadiusKm,
      escalation_stage: r.escalationStage,
      custom_stage2_minutes: r.customStage2Minutes ?? null,
      custom_stage3_minutes: r.customStage3Minutes ?? null,
      hospital_verified_by_uid: r.hospitalVerifiedByUid ?? null,
      hospital_verified_by_name: r.hospitalVerifiedByName ?? null,
      hospital_verified_at: r.hospitalVerifiedAt ?? null,
      hospital_verification_notes: r.hospitalVerificationNotes ?? null,
      info_request_message: r.infoRequestMessage ?? null,
      matching_started_at: r.matchingStartedAt ?? null,
      last_escalated_at: r.lastEscalatedAt ?? null,
      expires_at: r.expiresAt,
      duplicate_of_request_id: r.duplicateOfRequestId ?? null,
      flagged_reason: r.flaggedReason ?? null,
      flag_reviewed_by: r.flagReviewedBy ?? null,
      flag_reviewed_at: r.flagReviewedAt ?? null,
      flag_decision_notes: r.flagDecisionNotes ?? null,
      idempotency_key: r.idempotencyKey ?? null,
      fulfilled_by_institution_id: r.fulfilledByInstitutionId ?? null,
      closure_notes: r.closureNotes ?? null,
      closed_at: r.closedAt ?? null,
      closed_by_uid: r.closedByUid ?? null,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    });
    throwIfError(error, "saveBloodRequest");
    return r;
  }

  // ---- Donor Responses ----
  async getDonorResponse(
    requestId: string,
    donorUid: string
  ): Promise<DonorResponse | null> {
    const { data, error } = await this.sb()
      .from("bc_donor_responses")
      .select("*")
      .eq("id", `${requestId}_${donorUid}`)
      .maybeSingle();
    throwIfError(error, "getDonorResponse");
    return data ? mapResponse(data) : null;
  }

  async listResponsesForRequest(requestId: string): Promise<DonorResponse[]> {
    const { data, error } = await this.sb()
      .from("bc_donor_responses")
      .select("*")
      .eq("request_id", requestId)
      .order("distance_km", { ascending: true });
    throwIfError(error, "listResponsesForRequest");
    return (data ?? []).map(mapResponse);
  }

  async listResponsesForDonor(donorUid: string): Promise<DonorResponse[]> {
    const { data, error } = await this.sb()
      .from("bc_donor_responses")
      .select("*")
      .eq("donor_uid", donorUid)
      .order("invited_at", { ascending: false });
    throwIfError(error, "listResponsesForDonor");
    return (data ?? []).map(mapResponse);
  }

  async createDonorInvitationIfAbsent(response: DonorResponse): Promise<boolean> {
    const { error } = await this.sb().from("bc_donor_responses").insert({
      id: `${response.requestId}_${response.donorUid}`,
      request_id: response.requestId,
      donor_uid: response.donorUid,
      donor_name: response.donorName,
      donor_blood_group: response.donorBloodGroup,
      distance_km: response.distanceKm,
      radius_stage_km: response.radiusStageKm,
      status: response.status,
      consent_to_share_contact: response.consentToShareContact,
      shared_contact_phone: response.sharedContactPhone ?? null,
      shared_contact_email: response.sharedContactEmail ?? null,
      shared_with_name: response.sharedWithName ?? null,
      invited_at: response.invitedAt,
      responded_at: response.respondedAt ?? null,
      notes: response.notes ?? null,
    });
    if (error?.code === "23505") return false;
    throwIfError(error, "createDonorInvitationIfAbsent");
    return true;
  }

  async saveDonorResponse(response: DonorResponse): Promise<DonorResponse> {
    const id = `${response.requestId}_${response.donorUid}`;
    const { error } = await this.sb().from("bc_donor_responses").upsert({
      id,
      request_id: response.requestId,
      donor_uid: response.donorUid,
      donor_name: response.donorName,
      donor_blood_group: response.donorBloodGroup,
      distance_km: response.distanceKm,
      radius_stage_km: response.radiusStageKm,
      status: response.status,
      consent_to_share_contact: response.consentToShareContact,
      shared_contact_phone: response.sharedContactPhone ?? null,
      shared_contact_email: response.sharedContactEmail ?? null,
      shared_with_name: response.sharedWithName ?? null,
      invited_at: response.invitedAt,
      responded_at: response.respondedAt ?? null,
      notes: response.notes ?? null,
    });
    throwIfError(error, "saveDonorResponse");
    return { ...response, id };
  }

  // ---- Screening ----
  async listScreeningRecords(donorUid: string): Promise<ScreeningRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_screening_records")
      .select("*")
      .eq("donor_uid", donorUid)
      .order("created_at", { ascending: false });
    throwIfError(error, "listScreeningRecords");
    return (data ?? []).map((d) => ({
      id: d.id,
      donorUid: d.donor_uid ?? undefined,
      sessionId: d.session_id ?? undefined,
      guidelineVersion: d.guideline_version,
      language: d.language,
      answers: d.answers ?? {},
      outcome: d.outcome,
      reasons: d.reasons ?? [],
      nextStep: d.next_step,
      medicalOfficerApproved: d.medical_officer_approved,
      createdAt: d.created_at,
    }));
  }

  async saveScreeningRecord(r: ScreeningRecord): Promise<ScreeningRecord> {
    const { error } = await this.sb().from("bc_screening_records").upsert({
      id: r.id,
      donor_uid: r.donorUid ?? null,
      session_id: r.sessionId ?? null,
      guideline_version: r.guidelineVersion,
      language: r.language,
      answers: r.answers,
      outcome: r.outcome,
      reasons: r.reasons,
      next_step: r.nextStep,
      medical_officer_approved: r.medicalOfficerApproved,
      created_at: r.createdAt,
    });
    throwIfError(error, "saveScreeningRecord");
    return r;
  }

  // ---- Donations & Certificates ----
  async getDonationRecord(id: string): Promise<DonationRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_donation_records")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error, "getDonationRecord");
    return data ? mapDonation(data) : null;
  }

  async listDonationRecords(): Promise<DonationRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_donation_records")
      .select("*")
      .order("created_at", { ascending: false });
    throwIfError(error, "listDonationRecords");
    return (data ?? []).map(mapDonation);
  }

  async saveDonationRecord(d: DonationRecord): Promise<DonationRecord> {
    const { error } = await this.sb().from("bc_donation_records").upsert({
      id: d.id,
      donor_uid: d.donorUid,
      donor_name: d.donorName,
      donation_date: d.donationDate,
      donation_type: d.donationType,
      facility_name: d.facilityName,
      institution_id: d.institutionId ?? null,
      location: d.location,
      evidence_file_name: d.evidenceFileName ?? null,
      evidence_storage_path: d.evidenceStoragePath ?? null,
      status: d.status,
      reviewed_by_uid: d.reviewedByUid ?? null,
      reviewed_by_name: d.reviewedByName ?? null,
      review_notes: d.reviewNotes ?? null,
      reviewed_at: d.reviewedAt ?? null,
      certificate_id: d.certificateId ?? null,
      created_at: d.createdAt,
      updated_at: d.updatedAt,
    });
    throwIfError(error, "saveDonationRecord");
    return d;
  }

  async findDuplicateDonation(
    donorUid: string,
    donationDate: string,
    facilityName: string
  ): Promise<DonationRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_donation_records")
      .select("*")
      .eq("donor_uid", donorUid)
      .eq("donation_date", donationDate);
    throwIfError(error, "findDuplicateDonation");
    const norm = facilityName.trim().toLowerCase();
    const match = (data ?? []).find(
      (r) => String(r.facility_name).trim().toLowerCase() === norm
    );
    return match ? mapDonation(match) : null;
  }

  async getCertificate(id: string): Promise<CertificateRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_certificates")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error, "getCertificate");
    return data ? mapCert(data) : null;
  }

  async getCertificateByDonation(
    donationRecordId: string
  ): Promise<CertificateRecord | null> {
    const { data, error } = await this.sb()
      .from("bc_certificates")
      .select("*")
      .eq("donation_record_id", donationRecordId)
      .maybeSingle();
    throwIfError(error, "getCertificateByDonation");
    return data ? mapCert(data) : null;
  }

  async listCertificatesForDonor(
    donorUid: string
  ): Promise<CertificateRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_certificates")
      .select("*")
      .eq("donor_uid", donorUid)
      .order("issued_at", { ascending: false });
    throwIfError(error, "listCertificatesForDonor");
    return (data ?? []).map(mapCert);
  }

  async issueCertificateOnce(
    cert: CertificateRecord
  ): Promise<CertificateRecord> {
    const existing = await this.getCertificateByDonation(cert.donationRecordId);
    if (existing) return existing;
    const { error } = await this.sb().from("bc_certificates").insert({
      id: cert.id,
      donation_record_id: cert.donationRecordId,
      donor_uid: cert.donorUid,
      donor_name: cert.donorName,
      facility_name: cert.facilityName,
      donation_date: cert.donationDate,
      status: cert.status,
      issued_at: cert.issuedAt,
    });
    if (error?.code === "23505") {
      const winner = await this.getCertificateByDonation(cert.donationRecordId);
      if (winner) return winner;
    }
    throwIfError(error, "issueCertificateOnce");
    return cert;
  }

  // ---- Verifications ----
  async listVerificationRecords(
    entityId?: string
  ): Promise<VerificationRecord[]> {
    let q = this.sb().from("bc_verification_records").select("*");
    if (entityId) q = q.eq("entity_id", entityId);
    const { data, error } = await q.order("created_at", { ascending: false });
    throwIfError(error, "listVerificationRecords");
    return (data ?? []).map((v) => ({
      id: v.id,
      entityType: v.entity_type,
      entityId: v.entity_id,
      action: v.action,
      reason: v.reason,
      evidencePath: v.evidence_path ?? undefined,
      reviewedByUid: v.reviewed_by_uid,
      reviewedByName: v.reviewed_by_name,
      createdAt: v.created_at,
    }));
  }

  async saveVerificationRecord(
    r: VerificationRecord
  ): Promise<VerificationRecord> {
    const { error } = await this.sb().from("bc_verification_records").upsert({
      id: r.id,
      entity_type: r.entityType,
      entity_id: r.entityId,
      action: r.action,
      reason: r.reason,
      evidence_path: r.evidencePath ?? null,
      reviewed_by_uid: r.reviewedByUid,
      reviewed_by_name: r.reviewedByName,
      created_at: r.createdAt,
    });
    throwIfError(error, "saveVerificationRecord");
    return r;
  }

  // ---- Notifications ----
  async listNotificationsForUser(uid: string): Promise<NotificationRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_notifications")
      .select("*")
      .eq("user_uid", uid)
      .order("created_at", { ascending: false });
    throwIfError(error, "listNotificationsForUser");
    return (data ?? []).map((n) => ({
      id: n.id,
      userUid: n.user_uid,
      eventKey: n.event_key,
      type: n.type,
      title: n.title,
      body: n.body,
      relatedRequestId: n.related_request_id ?? undefined,
      link: n.link ?? undefined,
      read: n.read,
      stopped: n.stopped,
      createdAt: n.created_at,
    }));
  }

  async createNotificationIfAbsent(n: NotificationRecord): Promise<boolean> {
    const { error } = await this.sb().from("bc_notifications").insert({
      id: n.id,
      user_uid: n.userUid,
      event_key: n.eventKey,
      type: n.type,
      title: n.title,
      body: n.body,
      related_request_id: n.relatedRequestId ?? null,
      link: n.link ?? null,
      read: n.read,
      stopped: Boolean(n.stopped),
      created_at: n.createdAt,
    });
    if (error?.code === "23505") return false;
    throwIfError(error, "createNotificationIfAbsent");
    return true;
  }

  async markNotificationRead(
    uid: string,
    notificationId: string
  ): Promise<void> {
    const { error } = await this.sb()
      .from("bc_notifications")
      .update({ read: true })
      .eq("id", notificationId)
      .eq("user_uid", uid);
    throwIfError(error, "markNotificationRead");
  }

  async stopNotificationsForRequest(requestId: string): Promise<number> {
    const { data, error } = await this.sb()
      .from("bc_notifications")
      .update({ stopped: true })
      .eq("related_request_id", requestId)
      .eq("stopped", false)
      .select("id");
    throwIfError(error, "stopNotificationsForRequest");
    return (data ?? []).length;
  }

  // ---- Reports & Admin Logs ----
  async listReports(): Promise<ReportRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_reports")
      .select("*")
      .order("created_at", { ascending: false });
    throwIfError(error, "listReports");
    return (data ?? []).map((r) => ({
      id: r.id,
      type: r.type,
      reporterUid: r.reporter_uid ?? undefined,
      reporterName: r.reporter_name,
      reporterEmail: r.reporter_email,
      subject: r.subject,
      message: r.message,
      relatedEntityId: r.related_entity_id ?? undefined,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  async saveReport(r: ReportRecord): Promise<ReportRecord> {
    const { error } = await this.sb().from("bc_reports").upsert({
      id: r.id,
      type: r.type,
      reporter_uid: r.reporterUid ?? null,
      reporter_name: r.reporterName,
      reporter_email: r.reporterEmail,
      subject: r.subject,
      message: r.message,
      related_entity_id: r.relatedEntityId ?? null,
      status: r.status,
      created_at: r.createdAt,
    });
    throwIfError(error, "saveReport");
    return r;
  }

  async listAdminLogs(limit = 200): Promise<AdminLogRecord[]> {
    const { data, error } = await this.sb()
      .from("bc_admin_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    throwIfError(error, "listAdminLogs");
    return (data ?? []).map((l) => ({
      id: l.id,
      actorUid: l.actor_uid,
      actorName: l.actor_name,
      actorRole: l.actor_role,
      action: l.action,
      targetType: l.target_type,
      targetId: l.target_id,
      details: l.details,
      createdAt: l.created_at,
    }));
  }

  async appendAdminLog(l: AdminLogRecord): Promise<void> {
    const { error } = await this.sb().from("bc_admin_logs").insert({
      id: l.id,
      actor_uid: l.actorUid,
      actor_name: l.actorName,
      actor_role: l.actorRole,
      action: l.action,
      target_type: l.targetType,
      target_id: l.targetId,
      details: l.details,
      created_at: l.createdAt,
    });
    throwIfError(error, "appendAdminLog");
  }

  // ---- Private Evidence ----
  async saveEvidenceBlob(blob: EvidenceBlob): Promise<void> {
    const { error } = await this.sb().from("bc_evidence_blobs").upsert({
      path: blob.path,
      file_name: blob.fileName,
      mime_type: blob.mimeType,
      size: blob.size,
      base64: blob.base64,
      owner_uid: blob.ownerUid,
      entity_type: blob.entityType,
      created_at: blob.createdAt,
    });
    throwIfError(error, "saveEvidenceBlob");
  }

  async getEvidenceBlob(blobPath: string): Promise<EvidenceBlob | null> {
    const { data, error } = await this.sb()
      .from("bc_evidence_blobs")
      .select("*")
      .eq("path", blobPath)
      .maybeSingle();
    throwIfError(error, "getEvidenceBlob");
    if (!data) return null;
    return {
      path: data.path,
      fileName: data.file_name,
      mimeType: data.mime_type,
      size: data.size,
      base64: data.base64,
      ownerUid: data.owner_uid,
      entityType: data.entity_type,
      createdAt: data.created_at,
    };
  }
}

// Row mappers
/* eslint-disable @typescript-eslint/no-explicit-any */
function mapUser(d: any): UserRecord {
  return {
    uid: d.uid,
    email: d.email,
    displayName: d.display_name,
    role: d.role,
    phone: d.phone ?? undefined,
    passwordHash: d.password_hash ?? undefined,
    authProvider: d.auth_provider,
    onboardingComplete: d.onboarding_complete,
    suspended: d.suspended,
    suspendedReason: d.suspended_reason ?? undefined,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function mapDonor(d: any): DonorProfile {
  return {
    uid: d.uid,
    name: d.name,
    email: d.email,
    phone: d.phone,
    gender: d.gender ?? undefined,
    dateOfBirth: d.date_of_birth ?? undefined,
    age: d.age ?? undefined,
    bloodGroup: d.blood_group,
    city: d.city,
    locality: d.locality,
    location: { lat: d.lat, lng: d.lng },
    locationConsent: d.location_consent,
    preferredContact: d.preferred_contact,
    photoUrl: d.photo_url ?? undefined,
    available: d.available,
    availabilityConfirmedAt: d.availability_confirmed_at ?? undefined,
    availabilityExpiresAt: d.availability_expires_at ?? undefined,
    pausedByDonor: d.paused_by_donor,
    lastDonationDate: d.last_donation_date ?? undefined,
    lastDonationType: d.last_donation_type ?? undefined,
    screeningStatus: d.screening_status,
    screeningUpdatedAt: d.screening_updated_at ?? undefined,
    notificationOptIn: d.notification_opt_in,
    pushEnabled: d.push_enabled,
    achievementsPublic: d.achievements_public,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function mapInstitution(d: any): InstitutionProfile {
  return {
    id: d.id,
    ownerUid: d.owner_uid,
    type: d.type,
    legalName: d.legal_name,
    registrationNumber: d.registration_number,
    representativeName: d.representative_name,
    address: d.address,
    locality: d.locality,
    city: d.city,
    location: { lat: d.lat, lng: d.lng },
    contactPhone: d.contact_phone,
    contactEmail: d.contact_email,
    hours: d.hours ?? undefined,
    verificationStatus: d.verification_status,
    clinicalPermissionsGranted: d.clinical_permissions_granted,
    evidenceFileName: d.evidence_file_name ?? undefined,
    evidenceStoragePath: d.evidence_storage_path ?? undefined,
    verificationNotes: d.verification_notes ?? undefined,
    verifiedBy: d.verified_by ?? undefined,
    verifiedAt: d.verified_at ?? undefined,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function mapStock(d: any): BloodStockEntry {
  return {
    id: d.id,
    institutionId: d.institution_id,
    bloodGroup: d.blood_group,
    availableUnits: d.available_units,
    reservedUnits: d.reserved_units,
    issuedUnits: d.issued_units,
    componentStocks: d.component_stocks ?? null,
    version: d.version,
    updatedByUid: d.updated_by_uid,
    updatedByName: d.updated_by_name,
    lastUpdatedAt: d.last_updated_at,
  };
}

function mapRequest(d: any): BloodRequest {
  return {
    id: d.id,
    requesterUid: d.requester_uid,
    requesterName: d.requester_name,
    patientName: d.patient_name ?? undefined,
    contactPhone: d.contact_phone,
    hospitalName: d.hospital_name,
    hospitalInstitutionId: d.hospital_institution_id ?? undefined,
    hospitalReferenceId: d.hospital_reference_id ?? undefined,
    locality: d.locality,
    location: { lat: d.lat, lng: d.lng },
    bloodGroup: d.blood_group,
    bloodGroupUnknown: Boolean(d.blood_group_unknown),
    bloodComponent: d.blood_component ?? "whole_blood",
    bloodComponentOther: d.blood_component_other ?? undefined,
    unitsRequested: d.units_requested,
    neededByDate: d.needed_by_date,
    neededByTime: d.needed_by_time ?? undefined,
    urgency: d.urgency,
    notes: d.notes ?? undefined,
    supportingDocFileName: d.supporting_doc_file_name ?? undefined,
    supportingDocStoragePath: d.supporting_doc_storage_path ?? undefined,
    status: d.status,
    currentRadiusKm: d.current_radius_km,
    escalationStage: d.escalation_stage,
    customStage2Minutes: d.custom_stage2_minutes ?? undefined,
    customStage3Minutes: d.custom_stage3_minutes ?? undefined,
    hospitalVerifiedByUid: d.hospital_verified_by_uid ?? undefined,
    hospitalVerifiedByName: d.hospital_verified_by_name ?? undefined,
    hospitalVerifiedAt: d.hospital_verified_at ?? undefined,
    hospitalVerificationNotes: d.hospital_verification_notes ?? undefined,
    infoRequestMessage: d.info_request_message ?? undefined,
    matchingStartedAt: d.matching_started_at ?? undefined,
    lastEscalatedAt: d.last_escalated_at ?? undefined,
    expiresAt: d.expires_at,
    duplicateOfRequestId: d.duplicate_of_request_id ?? undefined,
    flaggedReason: d.flagged_reason ?? undefined,
    flagReviewedBy: d.flag_reviewed_by ?? undefined,
    flagReviewedAt: d.flag_reviewed_at ?? undefined,
    flagDecisionNotes: d.flag_decision_notes ?? undefined,
    idempotencyKey: d.idempotency_key ?? undefined,
    fulfilledByInstitutionId: d.fulfilled_by_institution_id ?? undefined,
    closureNotes: d.closure_notes ?? undefined,
    closedAt: d.closed_at ?? undefined,
    closedByUid: d.closed_by_uid ?? undefined,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function mapResponse(d: any): DonorResponse {
  return {
    id: d.id,
    requestId: d.request_id,
    donorUid: d.donor_uid,
    donorName: d.donor_name,
    donorBloodGroup: d.donor_blood_group,
    distanceKm: d.distance_km,
    radiusStageKm: d.radius_stage_km,
    status: d.status,
    consentToShareContact: d.consent_to_share_contact,
    sharedContactPhone: d.shared_contact_phone ?? undefined,
    sharedContactEmail: d.shared_contact_email ?? undefined,
    sharedWithName: d.shared_with_name ?? undefined,
    invitedAt: d.invited_at,
    respondedAt: d.responded_at ?? undefined,
    notes: d.notes ?? undefined,
  };
}

function mapDonation(d: any): DonationRecord {
  return {
    id: d.id,
    donorUid: d.donor_uid,
    donorName: d.donor_name,
    donationDate: d.donation_date,
    donationType: d.donation_type,
    facilityName: d.facility_name,
    institutionId: d.institution_id ?? undefined,
    location: d.location,
    evidenceFileName: d.evidence_file_name ?? undefined,
    evidenceStoragePath: d.evidence_storage_path ?? undefined,
    status: d.status,
    reviewedByUid: d.reviewed_by_uid ?? undefined,
    reviewedByName: d.reviewed_by_name ?? undefined,
    reviewNotes: d.review_notes ?? undefined,
    reviewedAt: d.reviewed_at ?? undefined,
    certificateId: d.certificate_id ?? undefined,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  };
}

function mapCert(d: any): CertificateRecord {
  return {
    id: d.id,
    donationRecordId: d.donation_record_id,
    donorUid: d.donor_uid,
    donorName: d.donor_name,
    facilityName: d.facility_name,
    donationDate: d.donation_date,
    status: d.status,
    issuedAt: d.issued_at,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
