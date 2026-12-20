import { NextResponse } from "next/server";
import {
  createServerSession,
  getDashboardPathForRole,
  getSessionCookieOptions,
} from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { isGoogleAuthConfigured } from "@/lib/env";
import { getAdminAuth } from "@/lib/firebase/admin";

export async function POST(request: Request) {
  if (!isGoogleAuthConfigured()) {
    return NextResponse.json(
      { error: "Google sign-in is not configured for this environment." },
      { status: 404 }
    );
  }

  const adminAuth = await getAdminAuth();
  if (!adminAuth) {
    return NextResponse.json(
      { error: "Firebase Admin Auth is not configured." },
      { status: 500 }
    );
  }

  let body: { idToken?: string };
  try {
    body = (await request.json()) as { idToken?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.idToken) {
    return NextResponse.json({ error: "Missing Google ID token." }, { status: 400 });
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(body.idToken);
  } catch {
    return NextResponse.json(
      { error: "Could not verify Google sign-in token." },
      { status: 401 }
    );
  }

  const email = (decoded.email ?? "").toLowerCase();
  if (!email) {
    return NextResponse.json(
      { error: "Google account did not supply an email address." },
      { status: 400 }
    );
  }

  const store = getStore();
  let user = await store.getUserByUid(decoded.uid);
  if (!user) {
    user = await store.getUserByEmail(email);
  }

  if (!user) {
    const nowIso = new Date().toISOString();
    user = await store.saveUser({
      uid: decoded.uid,
      email,
      displayName: decoded.name ?? email.split("@")[0] ?? "Member",
      role: "patient",
      authProvider: "google",
      onboardingComplete: false, // Route new Google accounts through onboarding & consent
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (user.suspended) {
    return NextResponse.json(
      { error: "This account is currently suspended." },
      { status: 403 }
    );
  }

  const session = await createServerSession(user.uid);
  const response = NextResponse.json({
    ok: true,
    redirectTo: user.onboardingComplete
      ? getDashboardPathForRole(user.role)
      : "/onboarding",
  });
  response.cookies.set(
    getSessionCookieOptions(undefined, request).name,
    session.cookieValue,
    getSessionCookieOptions(undefined, request)
  );
  return response;
}
