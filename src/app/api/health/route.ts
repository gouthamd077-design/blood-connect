import { NextResponse } from "next/server";
import { getBackendMode, isGoogleAuthConfigured } from "@/lib/env";

export async function GET() {
  const backend = getBackendMode();
  return NextResponse.json({
    ok: backend !== "unconfigured",
    backend,
    googleAuthEnabled: isGoogleAuthConfigured(),
    timestamp: new Date().toISOString(),
  });
}
