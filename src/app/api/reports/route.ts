import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { contactReportSchema } from "@/lib/services/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
  const reports = await getStore().listReports();
  return NextResponse.json({ ok: true, reports });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`report:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = contactReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Check your message fields." },
      { status: 400 }
    );
  }

  const user = await getSessionUser();
  const report = await getStore().saveReport({
    id: randomId("rpt", 8),
    type: parsed.data.type,
    reporterUid: user?.uid,
    reporterName: parsed.data.reporterName,
    reporterEmail: parsed.data.reporterEmail,
    subject: parsed.data.subject,
    message: parsed.data.message,
    relatedEntityId: parsed.data.relatedEntityId,
    status: "open",
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, report }, { status: 201 });
}
