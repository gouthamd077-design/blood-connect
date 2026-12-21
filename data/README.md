# Official Karnataka Blood-Centre Data Intake

This directory holds the **header-only CSV template** for importing **real**
licensed blood centres and hospital blood units across all 31 districts of
Karnataka — without inventing centres, phone numbers, coordinates, or stock.

## Authorized sources

- **e-RaktKosh / MoHFW portal:** https://eraktkosh.mohfw.gov.in/eraktkoshPortal/
- **Karnataka State Blood Transfusion Council (KSBTC)** / State Health & Family Welfare Department published licensed blood-centre directory
- Authorized institutional registrations submitted directly via `/register?role=blood_bank` or `/register?role=hospital`

Do **not** scrape unsupported endpoints or invent placeholder centres/stock.

## Workflow

1. Copy `data/karnataka-centres.template.csv` to `data/karnataka-centres.csv`.
2. Fill rows with verified official data. Every row must include:
   - `legal_name`
   - `type` (`blood_bank` or `hospital`)
   - `registration_number` (used for deduplication; cannot be `PENDING`)
   - `district` (one of the 31 official Karnataka districts, e.g. `Bengaluru Urban`, `Dakshina Kannada`, `Vijayanagara`, `Mandya`)
   - `address`, `contact_phone`
   - `lat`, `lng` (valid coordinates inside Karnataka)
3. **Optional schema hardening (recommended before bulk import):** apply
   `supabase/migrations/20261221_statewide_districts.sql` to your Supabase
   project to drop `default 'Mandya'` on `city`, add `district`/`state` columns,
   and enforce unique `registration_number` at the DB level.
4. **Dry-run first (safe — zero DB writes):**
   ```powershell
   npx tsx scripts/import-karnataka-centres.ts data/karnataka-centres.csv
   ```
   Review the validation errors and the per-district coverage report.
5. **Apply to Supabase (server-only key, never commit or prefix with `NEXT_PUBLIC_`):**
   ```powershell
   $env:SUPABASE_URL="https://<your-project>.supabase.co"
   $env:SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
   npx tsx scripts/import-karnataka-centres.ts data/karnataka-centres.csv --apply
   ```
   - Add `--with-district-columns` if you applied `20261221_statewide_districts.sql`.
   - New centres default to `pending_verification` for admin approval in `/dashboard/admin`.
   - Only pass `--mark-verified` when the CSV itself comes directly from an admin-verified official government registry.
   - All 8 blood-group stock rows are initialized to `available_units = null` (`unreported`) so guessed stock is never shown as live availability.
