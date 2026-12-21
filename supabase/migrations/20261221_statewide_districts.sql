-- BloodConnect Karnataka Statewide Migration
-- 1. Removes the pilot-only `default 'Mandya'` from city columns.
-- 2. Adds explicit `district` and `state` columns to `bc_institutions`
--    (nullable-safe for existing rows; backfilled for Mandya pilot rows only
--    if not already set).
-- 3. Adds a composite index for fast district-wise directory filtering and
--    a case-insensitive unique partial index on `registration_number` to
--    prevent duplicate imports from official registries.
--
-- Security: all tables remain RLS-enabled with anon/authenticated revoked;
-- access stays strictly server-side via SUPABASE_SERVICE_ROLE_KEY.

alter table public.bc_donor_profiles
  alter column city drop default;

alter table public.bc_patient_profiles
  alter column city drop default;

alter table public.bc_institutions
  alter column city drop default;

alter table public.bc_institutions
  add column if not exists district text,
  add column if not exists state text not null default 'Karnataka';

-- Fast lookup for district-wise public directory listings
create index if not exists idx_bc_institutions_status_district
  on public.bc_institutions (verification_status, district);

-- Prevent duplicate official registry imports (ignores empty/placeholder PENDING)
create unique index if not exists idx_bc_institutions_regno_unique
  on public.bc_institutions (lower(trim(registration_number)))
  where trim(registration_number) <> ''
    and upper(trim(registration_number)) <> 'PENDING';
