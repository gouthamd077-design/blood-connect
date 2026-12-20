import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { randomId } from "@/lib/security/password";
import { runScheduledEscalationAndExpiry } from "@/lib/services/matching-service";

async function authorizeCron(request: Request): Promise<{ ok: boolean; actor: string }> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return { ok: true, actor: "vercel-cron" };
  }
  const user = await getSessionUser();
  if (user && user.role === "admin") {
    return { ok: true, actor: user.displayName };
  }
  return { ok: false, actor: "" };
}

export async function GET(request: Request) {
  const auth = await authorizeCron(request);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }
  const summary = await runScheduledEscalationAndExpiry();
  await getStore().appendAdminLog({
    id: randomId("log", 8),
    actorUid: "system_cron",
    actorName: auth.actor,
    actorRole: "admin",
    action: "cron.escalate_and_expire",
    targetType: "system",
    targetId: "matching_engine",
    details: `Processed ${summary.processed}, escalated ${summary.escalated}, expired ${summary.expired}, newly invited ${summary.newlyInvited}.`,
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, summary });
}

export async function POST(request: Request) {
  return GET(request);
}
