import { cookies } from "next/headers";
import { getStore } from "../db";
import { randomId, signSessionValue, verifySessionValue } from "../security/password";
import type { SessionUser, UserRole } from "../types";

export const SESSION_COOKIE_NAME = "bc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function createServerSession(uid: string): Promise<{
  cookieValue: string;
  tokenId: string;
  expiresAt: string;
}> {
  const store = getStore();
  const tokenId = randomId("sess", 16);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_TTL_SECONDS * 1000
  ).toISOString();

  await store.createSession({
    tokenId,
    uid,
    createdAt: now.toISOString(),
    expiresAt,
  });

  return {
    cookieValue: signSessionValue(tokenId, uid),
    tokenId,
    expiresAt,
  };
}

export function isSecureRequest(request?: Request): boolean {
  if (!request) {
    return Boolean(process.env.VERCEL || process.env.COOKIE_SECURE === "true");
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]!.trim().toLowerCase() === "https";
  }
  return request.url.startsWith("https://");
}

export function getSessionCookieOptions(
  maxAge = SESSION_TTL_SECONDS,
  request?: Request
) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isSecureRequest(request),
    path: "/",
    maxAge,
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return resolveSessionUserFromCookie(raw);
}

export async function resolveSessionUserFromCookie(
  rawCookie: string | undefined
): Promise<SessionUser | null> {
  const verified = verifySessionValue(rawCookie);
  if (!verified) return null;

  const store = getStore();
  const session = await store.getSession(verified.tokenId);
  if (!session || session.revokedAt) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null;

  const user = await store.getUserByUid(verified.uid);
  if (!user || user.suspended) return null;

  const result: SessionUser = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    onboardingComplete: user.onboardingComplete,
    suspended: user.suspended,
  };

  if (user.role === "hospital" || user.role === "blood_bank") {
    const inst = await store.getInstitutionByOwner(user.uid);
    if (inst) {
      result.institutionStatus = inst.verificationStatus;
      result.clinicalPermissionsGranted = inst.clinicalPermissionsGranted;
    }
  }

  return result;
}

export function getDashboardPathForRole(role: UserRole): string {
  switch (role) {
    case "donor":
      return "/dashboard/donor";
    case "patient":
      return "/dashboard/patient";
    case "hospital":
    case "blood_bank":
      return "/dashboard/institution";
    case "admin":
      return "/dashboard/admin";
  }
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const verified = verifySessionValue(raw);
  if (verified) {
    await getStore().revokeSession(verified.tokenId);
  }
}

export function roleAllowed(
  user: SessionUser | null,
  allowedRoles: UserRole[]
): user is SessionUser {
  return Boolean(user && allowedRoles.includes(user.role));
}
