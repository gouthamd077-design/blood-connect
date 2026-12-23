import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { isIntervalEligible } from "@/lib/domain/matching";
import { z } from "zod";

const weeklySchema = z.object({
  action: z.enum([
    "available",
    "unavailable",
    "recently_donated",
    "update_location",
  ]),
  lastDonationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  locality: z.string().trim().min(2).max(100).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "donor") {
    return NextResponse.json(
      { error: "Only registered donors can confirm weekly availability." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = weeklySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid confirmation action." },
      { status: 400 }
    );
  }

  const store = getStore();
  const profile = await store.getDonorProfile(user.uid);
  if (!profile) {
    return NextResponse.json({ error: "Donor profile not found." }, { status: 404 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const data = parsed.data;

  if (data.action === "available") {
    // STRICT CRITERIA GATE: donor MUST have passed preliminary eligibility pre-check
    if (profile.screeningStatus !== "basic_criteria_satisfied") {
      return NextResponse.json(
        {
          error:
            "Complete and pass the preliminary donation eligibility check before marking yourself available to donate.",
          requiresEligibility: true,
        },
        { status: 403 }
      );
    }
    // Never auto-reactivate donors whose donation interval has not elapsed
    if (!isIntervalEligible(profile, now)) {
      return NextResponse.json(
        {
          error:
            "Your post-donation deferral period has not elapsed yet. You cannot be reactivated until the required interval passes.",
        },
        { status: 403 }
      );
    }
    profile.available = true;
    profile.pausedByDonor = false;
    profile.availabilityConfirmedAt = nowIso;
    profile.availabilityExpiresAt = sevenDaysLater;
  } else if (data.action === "unavailable") {
    profile.available = false;
    profile.pausedByDonor = true;
    profile.availabilityConfirmedAt = nowIso;
  } else if (data.action === "recently_donated") {
    profile.lastDonationDate = data.lastDonationDate ?? nowIso.slice(0, 10);
    profile.available = false;
    profile.pausedByDonor = true;
    profile.availabilityConfirmedAt = nowIso;
  } else if (data.action === "update_location") {
    if (data.city) profile.city = data.city;
    if (data.locality) profile.locality = data.locality;
    if (data.lat !== undefined && data.lng !== undefined) {
      profile.location = { lat: data.lat, lng: data.lng };
    }
    profile.availabilityConfirmedAt = nowIso;
  }

  profile.updatedAt = nowIso;
  await store.saveDonorProfile(profile);

  return NextResponse.json({
    ok: true,
    profile,
    note: "Weekly availability saved. Final medical eligibility is always decided at the blood centre.",
  });
}
