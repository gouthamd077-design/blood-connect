/**
 * Admin-reviewed importer for official Karnataka licensed blood-centre CSV files.
 *
 * SAFETY & HONESTY RULES:
 * - Dry-run by default: validates every row and prints a district-wise report
 *   without touching the database unless `--apply` is explicitly passed.
 * - Never invents centres, phone numbers, coordinates, or blood stock.
 * - Initializes all 8 blood-group stock slots to `available_units = null`
 *   ("unreported") so no guessed or stale counts appear as live availability.
 * - New records start as `pending_verification` unless `--mark-verified` is
 *   explicitly passed by an admin importing an already-verified official source.
 * - Uses deterministic IDs derived from `registration_number` and checks
 *   existing rows so re-running never creates duplicates.
 *
 * Usage:
 *   # Validate only (dry run — safe, no DB writes)
 *   npx tsx scripts/import-karnataka-centres.ts data/karnataka-centres.csv
 *
 *   # Import into Supabase (requires server-only env vars)
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     npx tsx scripts/import-karnataka-centres.ts data/karnataka-centres.csv --apply
 *
 *   # Optional: mark imported official-registry rows verified immediately
 *   ... --apply --mark-verified
 *
 *   # Optional: also populate `district` & `state` columns after applying
 *   # supabase/migrations/20261221_statewide_districts.sql
 *   ... --apply --with-district-columns
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  BLOOD_GROUPS,
  KARNATAKA_DISTRICTS,
  bloodGroupKey,
  findDistrictByName,
  isWithinKarnataka,
} from "../src/lib/domain/blood";

interface ParsedCentreRow {
  lineNumber: number;
  id: string;
  ownerUid: string;
  type: "blood_bank" | "hospital";
  legalName: string;
  registrationNumber: string;
  district: string;
  city: string;
  locality: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  hours: string;
  lat: number;
  lng: number;
  sourceName: string;
  sourceUrl: string;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseCsv(content: string): {
  headers: string[];
  rows: Array<{ lineNumber: number; values: Record<string, string> }>;
} {
  const rawLines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const nonEmpty = rawLines
    .map((text, idx) => ({ text, lineNumber: idx + 1 }))
    .filter((l) => l.text.trim().length > 0 && !l.text.trim().startsWith("#"));

  if (nonEmpty.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(nonEmpty[0]!.text).map((h) =>
    h.toLowerCase().replace(/\s+/g, "_")
  );
  const rows = nonEmpty.slice(1).map(({ text, lineNumber }) => {
    const cols = parseCsvLine(text);
    const values: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) {
      values[headers[i]!] = (cols[i] ?? "").trim();
    }
    return { lineNumber, values };
  });

  return { headers, rows };
}

function normalizeType(raw: string): "blood_bank" | "hospital" | null {
  const v = raw.trim().toLowerCase();
  if (!v) return "blood_bank";
  if (
    v === "blood_bank" ||
    v === "blood bank" ||
    v === "blood_centre" ||
    v === "blood centre" ||
    v === "blood center"
  ) {
    return "blood_bank";
  }
  if (v === "hospital" || v === "hospital_blood_unit" || v === "hospital unit") {
    return "hospital";
  }
  return null;
}

function deterministicHash(regNo: string): string {
  return crypto
    .createHash("sha256")
    .update(`bloodconnect:ka:${regNo.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 12);
}

function validateRow(
  lineNumber: number,
  values: Record<string, string>
): { row?: ParsedCentreRow; error?: string } {
  const legalName = values.legal_name ?? values.name ?? "";
  if (legalName.length < 2) {
    return { error: `Line ${lineNumber}: missing legal_name.` };
  }

  const registrationNumber =
    values.registration_number ?? values.licence_number ?? values.license_number ?? "";
  if (registrationNumber.length < 3 || registrationNumber.toUpperCase() === "PENDING") {
    return {
      error: `Line ${lineNumber} (${legalName}): valid registration_number is required.`,
    };
  }

  const type = normalizeType(values.type ?? values.category ?? "");
  if (!type) {
    return {
      error: `Line ${lineNumber} (${legalName}): invalid type "${values.type}". Use "blood_bank" or "hospital".`,
    };
  }

  const districtInput = values.district ?? "";
  const matchedDistrict = findDistrictByName(districtInput);
  if (!matchedDistrict) {
    return {
      error: `Line ${lineNumber} (${legalName}): district "${districtInput}" did not match any of the 31 official Karnataka districts.`,
    };
  }

  const address = values.address ?? "";
  if (address.length < 5) {
    return {
      error: `Line ${lineNumber} (${legalName}): full address is required.`,
    };
  }

  const contactPhone = values.contact_phone ?? values.phone ?? "";
  if (contactPhone.length < 7) {
    return {
      error: `Line ${lineNumber} (${legalName}): valid contact_phone is required.`,
    };
  }

  const latRaw = values.lat ?? values.latitude ?? "";
  const lngRaw = values.lng ?? values.longitude ?? "";
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (
    !latRaw ||
    !lngRaw ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    (lat === 0 && lng === 0)
  ) {
    return {
      error: `Line ${lineNumber} (${legalName}): explicit valid lat and lng coordinates are required.`,
    };
  }
  if (!isWithinKarnataka({ lat, lng })) {
    return {
      error: `Line ${lineNumber} (${legalName}): coordinates (${lat}, ${lng}) appear outside Karnataka bounds.`,
    };
  }

  const hash = deterministicHash(registrationNumber);
  const city = values.city?.trim() || matchedDistrict.hq;
  const locality = values.locality?.trim() || city;
  const contactEmail =
    values.contact_email?.trim().toLowerCase() ||
    `unclaimed+${hash}@import.bloodconnect.invalid`;

  return {
    row: {
      lineNumber,
      id: `inst_ka_${hash}`,
      ownerUid: `usr_ka_${hash}`,
      type,
      legalName,
      registrationNumber,
      district: matchedDistrict.name,
      city,
      locality,
      address,
      contactPhone,
      contactEmail,
      hours: values.hours?.trim() || "",
      lat,
      lng,
      sourceName: values.source_name?.trim() || "Official registry CSV",
      sourceUrl: values.source_url?.trim() || "",
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith("--"));
  const apply = args.includes("--apply");
  const markVerified = args.includes("--mark-verified");
  const withDistrictColumns = args.includes("--with-district-columns");

  if (!fileArg) {
    console.error(
      "Usage: npx tsx scripts/import-karnataka-centres.ts <path-to-csv> [--apply] [--mark-verified] [--with-district-columns]"
    );
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File not found: ${resolvedPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(resolvedPath, "utf8");
  const { headers, rows } = parseCsv(raw);
  if (headers.length === 0) {
    console.error("CSV is empty or has no header row.");
    process.exit(1);
  }

  const seenRegNos = new Set<string>();
  const validRows: ParsedCentreRow[] = [];
  const errors: string[] = [];
  let duplicateInFile = 0;

  for (const r of rows) {
    const res = validateRow(r.lineNumber, r.values);
    if (res.error || !res.row) {
      errors.push(res.error ?? `Line ${r.lineNumber}: invalid row.`);
      continue;
    }
    const key = res.row.registrationNumber.trim().toLowerCase();
    if (seenRegNos.has(key)) {
      duplicateInFile += 1;
      continue;
    }
    seenRegNos.add(key);
    validRows.push(res.row);
  }

  const byDistrict = new Map<string, number>();
  for (const d of KARNATAKA_DISTRICTS) byDistrict.set(d.name, 0);
  for (const row of validRows) {
    byDistrict.set(row.district, (byDistrict.get(row.district) ?? 0) + 1);
  }

  console.log("=== BloodConnect Karnataka CSV Validation Report ===");
  console.log(`File: ${resolvedPath}`);
  console.log(`Mode: ${apply ? "APPLY (writes to Supabase)" : "DRY RUN (no DB writes)"}`);
  console.log(
    `Verification status on import: ${markVerified ? "verified" : "pending_verification"}`
  );
  console.log(`Data rows read: ${rows.length}`);
  console.log(`Valid unique rows: ${validRows.length}`);
  console.log(`Duplicates skipped in CSV: ${duplicateInFile}`);
  console.log(`Errors: ${errors.length}`);

  if (errors.length > 0) {
    console.log("\nValidation errors:");
    for (const err of errors.slice(0, 25)) console.log(`  - ${err}`);
    if (errors.length > 25) {
      console.log(`  ... and ${errors.length - 25} more.`);
    }
  }

  const covered = Array.from(byDistrict.entries()).filter(([, count]) => count > 0);
  console.log(`\nDistricts covered in CSV: ${covered.length} / ${KARNATAKA_DISTRICTS.length}`);
  for (const [dist, count] of covered) {
    console.log(`  - ${dist}: ${count}`);
  }

  if (!apply) {
    console.log("\nDry run complete. No database records were modified.");
    console.log("Pass --apply with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to import.");
    return;
  }

  if (validRows.length === 0) {
    console.log("\nNo valid rows to import.");
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
    process.exit(1);
  }

  const sb = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Skip registration numbers already stored in bc_institutions
  const { data: existingRows, error: existingErr } = await sb
    .from("bc_institutions")
    .select("registration_number");
  if (existingErr) {
    throw new Error(`Failed reading existing institutions: ${existingErr.message}`);
  }
  const existingRegNos = new Set(
    (existingRows ?? []).map((r) =>
      String(r.registration_number ?? "").trim().toLowerCase()
    )
  );

  const nowIso = new Date().toISOString();
  let inserted = 0;
  let skippedExisting = 0;

  for (const row of validRows) {
    if (existingRegNos.has(row.registrationNumber.trim().toLowerCase())) {
      skippedExisting += 1;
      continue;
    }

    const ownerRow = {
      uid: row.ownerUid,
      email: row.contactEmail,
      display_name: row.legalName,
      role: row.type,
      phone: row.contactPhone,
      password_hash: null,
      auth_provider: "password",
      onboarding_complete: false,
      suspended: false,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const { error: userErr } = await sb.from("bc_users").upsert(ownerRow);
    if (userErr) {
      throw new Error(`Failed upserting owner ${row.ownerUid}: ${userErr.message}`);
    }

    const notesParts = [`Imported from ${row.sourceName}`];
    if (row.sourceUrl) notesParts.push(`Source: ${row.sourceUrl}`);
    notesParts.push("Stock initialized as unreported until centre updates it.");

    const instRow: Record<string, unknown> = {
      id: row.id,
      owner_uid: row.ownerUid,
      type: row.type,
      legal_name: row.legalName,
      registration_number: row.registrationNumber,
      representative_name: "Unclaimed registry listing",
      address: row.address,
      locality: row.locality,
      city: row.city,
      lat: row.lat,
      lng: row.lng,
      contact_phone: row.contactPhone,
      contact_email: row.contactEmail,
      hours: row.hours || null,
      verification_status: markVerified ? "verified" : "pending_verification",
      clinical_permissions_granted: false,
      verification_notes: notesParts.join(" · "),
      verified_by: markVerified ? "official_csv_import" : null,
      verified_at: markVerified ? nowIso : null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    if (withDistrictColumns) {
      instRow.district = row.district;
      instRow.state = "Karnataka";
    }

    const { error: instErr } = await sb.from("bc_institutions").insert(instRow);
    if (instErr) {
      throw new Error(`Failed inserting ${row.legalName}: ${instErr.message}`);
    }

    // Initialize all 8 blood groups as unreported (available_units = null)
    const stockSlots = BLOOD_GROUPS.map((bg) => ({
      id: `${row.id}_${bloodGroupKey(bg)}`,
      institution_id: row.id,
      blood_group: bg,
      available_units: null,
      reserved_units: 0,
      issued_units: 0,
      version: 0,
      updated_by_uid: row.ownerUid,
      updated_by_name: "Official CSV Import (unreported)",
      last_updated_at: null,
    }));
    const { error: stockErr } = await sb
      .from("bc_blood_stock")
      .upsert(stockSlots, { onConflict: "institution_id,blood_group" });
    if (stockErr) {
      throw new Error(`Failed initializing stock for ${row.legalName}: ${stockErr.message}`);
    }

    inserted += 1;
  }

  console.log(`\nImport complete: inserted=${inserted}, skipped_existing=${skippedExisting}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
