export type BackendMode = "supabase" | "firebase" | "demo" | "unconfigured";

export function isSupabaseAdminConfigured(): boolean {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  return Boolean(url && key);
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

export function isDemoModeAllowed(): boolean {
  return process.env.DEMO_MODE === "true" || process.env.NODE_ENV !== "production";
}

export function getBackendMode(): BackendMode {
  if (process.env.DATA_BACKEND === "supabase" && isSupabaseAdminConfigured()) {
    return "supabase";
  }
  if (process.env.DATA_BACKEND === "firebase" && isFirebaseAdminConfigured()) {
    return "firebase";
  }
  if (isSupabaseAdminConfigured() && process.env.DATA_BACKEND !== "demo") {
    return "supabase";
  }
  if (isFirebaseAdminConfigured() && process.env.DATA_BACKEND !== "demo") {
    return "firebase";
  }
  if (isDemoModeAllowed()) {
    return "demo";
  }
  return "unconfigured";
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true" &&
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  );
}

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production" && !isDemoModeAllowed()) {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return "bloodconnect-dev-only-secret-change-in-production";
}

export function getEscalationTimings(): {
  stage2Minutes: number;
  stage3Minutes: number;
  stockFreshnessHours: number;
  availabilityTtlHours: number;
} {
  const stage2 = Number(process.env.ESCALATION_STAGE_2_MINUTES ?? "5");
  const stage3 = Number(process.env.ESCALATION_STAGE_3_MINUTES ?? "10");
  const freshness = Number(process.env.STOCK_FRESHNESS_HOURS ?? "24");
  const availTtl = Number(process.env.DONOR_AVAILABILITY_TTL_HOURS ?? "24");
  return {
    stage2Minutes: Number.isFinite(stage2) && stage2 > 0 ? stage2 : 5,
    stage3Minutes: Number.isFinite(stage3) && stage3 > stage2 ? stage3 : 10,
    stockFreshnessHours: Number.isFinite(freshness) && freshness > 0 ? freshness : 24,
    availabilityTtlHours: Number.isFinite(availTtl) && availTtl > 0 ? availTtl : 24,
  };
}
