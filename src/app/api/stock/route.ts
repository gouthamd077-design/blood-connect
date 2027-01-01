import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { ConflictError, getStore } from "@/lib/db";
import { BLOOD_GROUPS } from "@/lib/domain/blood";
import { randomId } from "@/lib/security/password";
import { stockUpdateSchema } from "@/lib/services/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user || (user.role !== "hospital" && user.role !== "blood_bank")) {
    return NextResponse.json({ error: "Institution access required." }, { status: 403 });
  }

  const store = getStore();
  const inst = await store.getInstitutionByOwner(user.uid);
  if (!inst) {
    return NextResponse.json({ error: "Institution profile not found." }, { status: 404 });
  }

  const rows = await store.listStockByInstitution(inst.id);
  const byGroup = new Map(rows.map((r) => [r.bloodGroup, r]));
  const normalized = BLOOD_GROUPS.map(
    (bg) =>
      byGroup.get(bg) ?? {
        id: `${inst.id}_${bg.replace("+", "_pos").replace("-", "_neg")}`,
        institutionId: inst.id,
        bloodGroup: bg,
        availableUnits: null,
        reservedUnits: 0,
        issuedUnits: 0,
        version: 0,
        updatedByUid: inst.ownerUid,
        updatedByName: inst.representativeName,
        lastUpdatedAt: null,
      }
  );

  return NextResponse.json({ ok: true, institution: inst, stock: normalized });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user || (user.role !== "hospital" && user.role !== "blood_bank")) {
    return NextResponse.json({ error: "Institution access required." }, { status: 403 });
  }

  const store = getStore();
  const inst = await store.getInstitutionByOwner(user.uid);
  if (!inst) {
    return NextResponse.json({ error: "Institution profile not found." }, { status: 404 });
  }

  // Strictly block stock edits until an administrator verifies the institution
  if (inst.verificationStatus !== "verified") {
    return NextResponse.json(
      {
        error:
          "Your institution is pending verification. Stock publishing is blocked until an administrator approves your account.",
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = stockUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid stock values." },
      { status: 400 }
    );
  }

  try {
    const updated = await store.updateStockAtomic({
      institutionId: inst.id,
      bloodGroup: parsed.data.bloodGroup,
      availableUnits: parsed.data.availableUnits,
      reservedUnits: parsed.data.reservedUnits,
      issuedUnits: parsed.data.issuedUnits,
      componentStocks: parsed.data.componentStocks,
      expectedVersion: parsed.data.expectedVersion,
      updatedByUid: user.uid,
      updatedByName: user.displayName,
    });

    await store.appendAdminLog({
      id: randomId("log", 8),
      actorUid: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      action: "stock.updated",
      targetType: "blood_stock",
      targetId: updated.id,
      details: `${inst.legalName} updated ${updated.bloodGroup}: avail=${updated.availableUnits ?? "unreported"}, reserved=${updated.reservedUnits}, issued=${updated.issuedUnits} (v${updated.version}).`,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, entry: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      return NextResponse.json(
        { error: err.message, conflict: true },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update stock." },
      { status: 400 }
    );
  }
}
