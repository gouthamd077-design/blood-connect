import { getBackendMode } from "../env";
import {
  DemoDataStore,
  nextDemoCertificateId,
  nextDemoRequestId,
} from "./demo-store";
import {
  FirestoreDataStore,
  nextFirestoreSequence,
} from "./firestore-store";
import {
  SupabaseDataStore,
  nextSupabaseSequence,
} from "./supabase-store";
import type { BloodConnectStore } from "./types";

const demoStore = new DemoDataStore();
const firestoreStore = new FirestoreDataStore();
const supabaseStore = new SupabaseDataStore();

export function getStore(): BloodConnectStore {
  const mode = getBackendMode();
  if (mode === "supabase") return supabaseStore;
  if (mode === "firebase") return firestoreStore;
  if (mode === "demo") return demoStore;
  throw new Error(
    "Database backend is not configured. Provide Supabase or Firebase Admin credentials, or enable DEMO_MODE=true for the separate fictional demo project."
  );
}

export async function generateRequestId(): Promise<string> {
  const mode = getBackendMode();
  if (mode === "supabase") {
    return nextSupabaseSequence("request_seq", "BC-REQ");
  }
  if (mode === "firebase") {
    return nextFirestoreSequence("requestSeq", "BC-REQ");
  }
  return nextDemoRequestId();
}

export async function generateCertificateId(): Promise<string> {
  const mode = getBackendMode();
  if (mode === "supabase") {
    return nextSupabaseSequence("cert_seq", "BC-CERT");
  }
  if (mode === "firebase") {
    return nextFirestoreSequence("certSeq", "BC-CERT");
  }
  return nextDemoCertificateId();
}

export { ConflictError, ForbiddenError, NotFoundError } from "./types";
export type { BloodConnectStore } from "./types";
