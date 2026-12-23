import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { isIntervalEligible } from "@/lib/domain/matching";
import { randomId } from "@/lib/security/password";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

async function handleWeeklyVerify(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }

  const store = getStore();
  const donors = await store.listDonorProfiles();
  const now = new Date();
  const nowIso = now.toISOString();
  const weekBucket = nowIso.slice(0, 10);

  let reminded = 0;
  let markedUnconfirmed = 0;

  for (const donor of donors) {
    // Do NOT prompt or reactivate donors who are currently medically deferred / interval blocked
    if (donor.screeningStatus === "possible_temporary_deferral") continue;
    if (!isIntervalEligible(donor, now)) continue;

    const lastConfirmed = donor.availabilityConfirmedAt
      ? new Date(donor.availabilityConfirmedAt).getTime()
      : 0;
    const isStale = !lastConfirmed || now.getTime() - lastConfirmed >= SEVEN_DAYS_MS;

    if (isStale) {
      if (donor.available) {
        donor.available = false;
        donor.updatedAt = nowIso;
        await store.saveDonorProfile(donor);
        markedUnconfirmed += 1;
      }

      if (donor.notificationOptIn) {
        const sent = await store.createNotificationIfAbsent({
          id: randomId("notif", 8),
          userUid: donor.uid,
          eventKey: `weekly_verify:${donor.uid}:${weekBucket}`,
          type: "system",
          title: "Weekly availability confirmation",
          body: "Hi! Are you currently available to donate blood if someone nearby needs your help?",
          link: "/dashboard/donor",
          read: false,
          createdAt: nowIso,
        });
        if (sent) reminded += 1;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    checked: donors.length,
    reminded,
    markedUnconfirmed,
  });
}

export async function GET(request: Request) {
  return handleWeeklyVerify(request);
}

export async function POST(request: Request) {
  return handleWeeklyVerify(request);
}
