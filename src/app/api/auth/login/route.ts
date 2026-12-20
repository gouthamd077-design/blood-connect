import { NextResponse } from "next/server";
import {
  createServerSession,
  getDashboardPathForRole,
  getSessionCookieOptions,
} from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { getBackendMode } from "@/lib/env";
import { getAdminAuth } from "@/lib/firebase/admin";
import { safeInternalRedirect, verifyPassword } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { loginSchema } from "@/lib/services/validation";

const GENERIC_AUTH_ERROR = "Check your email or password and try again.";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`login:${ip}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? GENERIC_AUTH_ERROR },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;
  const rawNext =
    typeof body === "object" && body !== null && "next" in body
      ? String((body as { next?: unknown }).next ?? "")
      : null;

  const store = getStore();
  const mode = getBackendMode();

  let user = await store.getUserByEmail(email);

  if (mode === "firebase") {
    // Firebase client SDK signs in via ID token in /api/auth/google or verifies via Identity Toolkit REST if configured
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Firebase client API key is not configured on the server." },
        { status: 500 }
      );
    }
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    if (!verifyRes.ok) {
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
    }
    const data = (await verifyRes.json()) as { localId: string; email: string };
    const adminAuth = await getAdminAuth();
    if (!user && adminAuth) {
      const fbUser = await adminAuth.getUser(data.localId);
      user = await store.saveUser({
        uid: fbUser.uid,
        email: fbUser.email ?? email,
        displayName: fbUser.displayName ?? email.split("@")[0] ?? "Member",
        role: "patient",
        authProvider: "password",
        onboardingComplete: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  } else {
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
    }
  }

  if (!user) {
    return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
  }

  if (user.suspended) {
    return NextResponse.json(
      { error: "This account is currently suspended. Contact support for assistance." },
      { status: 403 }
    );
  }

  const session = await createServerSession(user.uid);
  const safeNext = safeInternalRedirect(rawNext);
  const redirectTo =
    user.onboardingComplete === false
      ? "/onboarding"
      : safeNext && isNextAllowedForRole(safeNext, user.role)
        ? safeNext
        : getDashboardPathForRole(user.role);

  const response = NextResponse.json({
    ok: true,
    user: {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      onboardingComplete: user.onboardingComplete,
    },
    redirectTo,
  });
  response.cookies.set(
    getSessionCookieOptions(undefined, request).name,
    session.cookieValue,
    getSessionCookieOptions(undefined, request)
  );
  return response;
}

function isNextAllowedForRole(path: string, role: string): boolean {
  if (path.startsWith("/dashboard/admin")) return role === "admin";
  if (path.startsWith("/dashboard/institution"))
    return role === "hospital" || role === "blood_bank";
  if (path.startsWith("/dashboard/donor")) return role === "donor";
  if (path.startsWith("/dashboard/patient")) return role === "patient";
  return true;
}
