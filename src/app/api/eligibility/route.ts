import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { evaluatePreCheck } from "@/lib/domain/eligibility";
import { randomId } from "@/lib/security/password";
import { z } from "zod";

const schema = z.object({
  language: z.enum(["en", "kn"]).default("en"),
  answers: z.record(z.string(), z.string()),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid pre-check answers." }, { status: 400 });
  }

  const result = evaluatePreCheck(parsed.data.answers);
  const user = await getSessionUser();
  const nowIso = new Date().toISOString();

  if (user && user.role === "donor") {
    const store = getStore();
    await store.saveScreeningRecord({
      id: randomId("scr", 8),
      donorUid: user.uid,
      guidelineVersion: result.guidelineVersion,
      language: parsed.data.language,
      answers: parsed.data.answers,
      outcome: result.outcome,
      reasons: result.reasons,
      nextStep: parsed.data.language === "kn" ? result.nextStepKn : result.nextStepEn,
      medicalOfficerApproved: false,
      createdAt: nowIso,
    });

    const profile = await store.getDonorProfile(user.uid);
    if (profile) {
      profile.screeningStatus = result.outcome;
      profile.screeningUpdatedAt = nowIso;
      profile.updatedAt = nowIso;
      await store.saveDonorProfile(profile);
    }
  }

  return NextResponse.json({
    ok: true,
    result,
    savedToAccount: Boolean(user && user.role === "donor"),
  });
}
