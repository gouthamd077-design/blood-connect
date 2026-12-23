-- BloodConnect Upgrade Migration:
-- 1. Adds blood component selection, patient name, hospital reference ID,
--    supporting document metadata, urgency timings, and hospital verification
--    workflow columns to `public.bc_blood_requests`.
-- 2. Updates `status` and `urgency` check constraints safely if present.
-- 3. Adds `public.bc_donation_camps` for verified upcoming blood donation camps
--    (starts empty — never invents camps).
--
-- Security: RLS remains enabled on all tables; anon/authenticated stay revoked.

alter table public.bc_blood_requests
  add column if not exists patient_name text,
  add column if not exists blood_group_unknown boolean not null default false,
  add column if not exists blood_component text not null default 'whole_blood',
  add column if not exists blood_component_other text,
  add column if not exists needed_by_time text,
  add column if not exists hospital_reference_id text,
  add column if not exists supporting_doc_file_name text,
  add column if not exists supporting_doc_storage_path text,
  add column if not exists custom_stage2_minutes integer,
  add column if not exists custom_stage3_minutes integer,
  add column if not exists hospital_verified_by_uid text,
  add column if not exists hospital_verified_by_name text,
  add column if not exists hospital_verified_at timestamptz,
  add column if not exists hospital_verification_notes text,
  add column if not exists info_request_message text;

-- Safely widen status check constraint if it exists
do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'bc_blood_requests'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%pending_review%';
  if cname is not null then
    execute format('alter table public.bc_blood_requests drop constraint %I', cname);
  end if;
end $$;

alter table public.bc_blood_requests
  add constraint bc_blood_requests_status_check
  check (status in (
    'pending_hospital_verification',
    'needs_info',
    'rejected',
    'pending_review',
    'matching',
    'in_progress',
    'fulfilled',
    'cancelled',
    'expired'
  ));

-- Safely widen urgency check constraint if it exists
do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'bc_blood_requests'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%routine%'
    and pg_get_constraintdef(con.oid) ilike '%emergency%';
  if cname is not null then
    execute format('alter table public.bc_blood_requests drop constraint %I', cname);
  end if;
end $$;

alter table public.bc_blood_requests
  add constraint bc_blood_requests_urgency_check
  check (urgency in ('routine', 'scheduled', 'urgent', 'emergency', 'critical'));

create index if not exists idx_bc_blood_requests_status_hospital
  on public.bc_blood_requests (status, hospital_institution_id);

-- Real blood donation camps table (RLS-locked, starts empty — zero fabricated camps)
create table if not exists public.bc_donation_camps (
  id text primary key,
  title text not null,
  organizer_name text not null,
  institution_id text references public.bc_institutions(id) on delete set null,
  venue text not null,
  district text not null,
  state text not null default 'Karnataka',
  camp_date date not null,
  start_time text not null,
  end_time text not null,
  contact_phone text,
  registration_url text,
  notes text,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.bc_donation_camps enable row level security;
revoke all on table public.bc_donation_camps from anon, authenticated;
grant select, insert, update, delete on table public.bc_donation_camps to service_role;

create index if not exists idx_bc_donation_camps_date_verified
  on public.bc_donation_camps (verified, camp_date);
