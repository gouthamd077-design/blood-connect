import crypto from "crypto";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { hashToken, randomId } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { forgotPasswordSchema } from "@/lib/services/validation";

const GENERIC_RESET_MSG = "If an account exists, we'll send a reset link.";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`reset:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid email address." },
      { status: 400 }
    );
  }

  const store = getStore();
  const user = await store.getUserByEmail(parsed.data.email);

  if (user) {
    const rawToken = crypto.randomBytes(24).toString("hex");
    await store.savePasswordReset({
      id: randomId("rst", 8),
      email: user.email,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    });
    // Note: Email delivery requires SMTP/Resend/Firebase Auth email provider in production.
  }

  return NextResponse.json({
    ok: true,
    message: GENERIC_RESET_MSG,
  });
}
