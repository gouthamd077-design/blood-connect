-- BloodConnect Mandya Pilot — Supabase Postgres Schema
-- All tables are prefixed with `bc_` to avoid collisions and have RLS enabled.
-- Operational reads/writes are performed strictly by Next.js server handlers
-- using the server-only SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY.

create table if not exists public.bc_users (
  uid text primary key,
  email text not null unique,
  display_name text not null,
  role text not null check (role in ('donor','patient','hospital','blood_bank','admin')),
  phone text,
  password_hash text,
  auth_provider text not null default 'password' check (auth_provider in ('password','google')),
  onboarding_complete boolean not null default false,
  suspended boolean not null default false,
  suspended_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bc_users_email_lower on public.bc_users (lower(email));
create index if not exists idx_bc_users_role on public.bc_users (role);

create table if not exists public.bc_sessions (
  token_id text primary key,
  uid text not null references public.bc_users(uid) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create index if not exists idx_bc_sessions_uid on public.bc_sessions (uid);

create table if not exists public.bc_password_resets (
  id text primary key,
  email text not null,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bc_donor_profiles (
  uid text primary key references public.bc_users(uid) on delete cascade,
  name text not null,
  email text not null,
  phone text not null,
  date_of_birth text,
  age integer,
  blood_group text not null check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  city text not null default 'Mandya',
  locality text not null,
  lat double precision not null,
  lng double precision not null,
  location_consent boolean not null default false,
  preferred_contact text not null default 'phone' check (preferred_contact in ('phone','email','sms')),
  photo_url text,
  available boolean not null default false,
  availability_confirmed_at timestamptz,
  availability_expires_at timestamptz,
  paused_by_donor boolean not null default false,
  last_donation_date text,
  last_donation_type text,
  screening_status text not null default 'not_completed',
  screening_updated_at timestamptz,
  notification_opt_in boolean not null default true,
  push_enabled boolean not null default false,
  achievements_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bc_donors_group_avail on public.bc_donor_profiles (blood_group, available);

create table if not exists public.bc_patient_profiles (
  uid text primary key references public.bc_users(uid) on delete cascade,
  name text not null,
  email text not null,
  phone text not null,
  city text not null default 'Mandya',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bc_institutions (
  id text primary key,
  owner_uid text not null unique references public.bc_users(uid) on delete cascade,
  type text not null check (type in ('hospital','blood_bank')),
  legal_name text not null,
  registration_number text not null,
  representative_name text not null,
  address text not null,
  locality text not null,
  city text not null default 'Mandya',
  lat double precision not null,
  lng double precision not null,
  contact_phone text not null,
  contact_email text not null,
  hours text,
  verification_status text not null default 'pending_verification'
    check (verification_status in ('pending_verification','verified','rejected','suspended')),
  clinical_permissions_granted boolean not null default false,
  evidence_file_name text,
  evidence_storage_path text,
  verification_notes text,
  verified_by text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bc_institutions_status on public.bc_institutions (verification_status);

create table if not exists public.bc_blood_stock (
  id text primary key,
  institution_id text not null references public.bc_institutions(id) on delete cascade,
  blood_group text not null check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  available_units integer check (available_units is null or available_units >= 0),
  reserved_units integer not null default 0 check (reserved_units >= 0),
  issued_units integer not null default 0 check (issued_units >= 0),
  version integer not null default 1 check (version >= 0),
  updated_by_uid text not null,
  updated_by_name text not null,
  last_updated_at timestamptz,
  unique (institution_id, blood_group)
);

create index if not exists idx_bc_stock_group on public.bc_blood_stock (blood_group);

create table if not exists public.bc_blood_requests (
  id text primary key,
  requester_uid text not null references public.bc_users(uid),
  requester_name text not null,
  contact_phone text not null,
  hospital_name text not null,
  hospital_institution_id text,
  locality text not null,
  lat double precision not null,
  lng double precision not null,
  blood_group text not null check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  units_requested integer not null check (units_requested > 0),
  needed_by_date text not null,
  urgency text not null check (urgency in ('routine','urgent','emergency')),
  notes text,
  status text not null check (status in ('pending_review','matching','in_progress','fulfilled','cancelled','expired')),
  current_radius_km integer not null default 5,
  escalation_stage integer not null default 1 check (escalation_stage in (1,2,3)),
  matching_started_at timestamptz,
  last_escalated_at timestamptz,
  expires_at timestamptz not null,
  duplicate_of_request_id text,
  flagged_reason text,
  flag_reviewed_by text,
  flag_reviewed_at timestamptz,
  flag_decision_notes text,
  idempotency_key text,
  fulfilled_by_institution_id text,
  closure_notes text,
  closed_at timestamptz,
  closed_by_uid text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bc_requests_status_locality on public.bc_blood_requests (status, locality, created_at desc);
create unique index if not exists idx_bc_requests_idempotency
  on public.bc_blood_requests (requester_uid, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.bc_donor_responses (
  id text primary key,
  request_id text not null references public.bc_blood_requests(id) on delete cascade,
  donor_uid text not null references public.bc_users(uid) on delete cascade,
  donor_name text not null,
  donor_blood_group text not null,
  distance_km double precision not null,
  radius_stage_km integer not null,
  status text not null check (status in ('invited','accepted','declined','expired')),
  consent_to_share_contact boolean not null default false,
  shared_contact_phone text,
  shared_contact_email text,
  shared_with_name text,
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  notes text,
  unique (request_id, donor_uid)
);

create index if not exists idx_bc_responses_donor on public.bc_donor_responses (donor_uid, invited_at desc);
create index if not exists idx_bc_responses_request on public.bc_donor_responses (request_id, status);

create table if not exists public.bc_screening_records (
  id text primary key,
  donor_uid text references public.bc_users(uid) on delete set null,
  session_id text,
  guideline_version text not null,
  language text not null check (language in ('en','kn')),
  answers jsonb not null default '{}'::jsonb,
  outcome text not null check (outcome in ('basic_criteria_satisfied','possible_temporary_deferral','medical_review_required')),
  reasons jsonb not null default '[]'::jsonb,
  next_step text not null,
  medical_officer_approved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_bc_screening_donor on public.bc_screening_records (donor_uid, created_at desc);

create table if not exists public.bc_donation_records (
  id text primary key,
  donor_uid text not null references public.bc_users(uid) on delete cascade,
  donor_name text not null,
  donation_date text not null,
  donation_type text not null check (donation_type in ('whole_blood','platelets','plasma','double_red_cells')),
  facility_name text not null,
  institution_id text,
  location text not null,
  evidence_file_name text,
  evidence_storage_path text,
  status text not null default 'pending' check (status in ('pending','verified','rejected','needs_info')),
  reviewed_by_uid text,
  reviewed_by_name text,
  review_notes text,
  reviewed_at timestamptz,
  certificate_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bc_donations_donor_date on public.bc_donation_records (donor_uid, donation_date desc);

create table if not exists public.bc_certificates (
  id text primary key,
  donation_record_id text not null unique references public.bc_donation_records(id) on delete cascade,
  donor_uid text not null references public.bc_users(uid) on delete cascade,
  donor_name text not null,
  facility_name text not null,
  donation_date text not null,
  status text not null default 'verified' check (status = 'verified'),
  issued_at timestamptz not null default now()
);

create index if not exists idx_bc_certs_donor on public.bc_certificates (donor_uid, issued_at desc);

create table if not exists public.bc_verification_records (
  id text primary key,
  entity_type text not null check (entity_type in ('institution','donation','request')),
  entity_id text not null,
  action text not null check (action in ('approved','rejected','needs_info','suspended','reinstated')),
  reason text not null,
  evidence_path text,
  reviewed_by_uid text not null,
  reviewed_by_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bc_verification_entity on public.bc_verification_records (entity_id, created_at desc);

create table if not exists public.bc_notifications (
  id text primary key,
  user_uid text not null references public.bc_users(uid) on delete cascade,
  event_key text not null,
  type text not null,
  title text not null,
  body text not null,
  related_request_id text,
  link text,
  read boolean not null default false,
  stopped boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_uid, event_key)
);

create index if not exists idx_bc_notifications_user on public.bc_notifications (user_uid, created_at desc);
create index if not exists idx_bc_notifications_req on public.bc_notifications (related_request_id);

create table if not exists public.bc_reports (
  id text primary key,
  type text not null check (type in ('contact','abuse','duplicate_appeal','stock_issue')),
  reporter_uid text,
  reporter_name text not null,
  reporter_email text not null,
  subject text not null,
  message text not null,
  related_entity_id text,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.bc_admin_logs (
  id text primary key,
  actor_uid text not null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bc_admin_logs_created on public.bc_admin_logs (created_at desc);

create table if not exists public.bc_evidence_blobs (
  path text primary key,
  file_name text not null,
  mime_type text not null,
  size integer not null,
  base64 text not null,
  owner_uid text not null,
  entity_type text not null check (entity_type in ('institution','donation')),
  created_at timestamptz not null default now()
);

create table if not exists public.bc_counters (
  name text primary key,
  value bigint not null default 0
);

insert into public.bc_counters (name, value)
values ('request_seq', 2), ('cert_seq', 1)
on conflict (name) do nothing;

-- Enable Row Level Security on EVERY table (strict server-side access only)
alter table public.bc_users enable row level security;
alter table public.bc_sessions enable row level security;
alter table public.bc_password_resets enable row level security;
alter table public.bc_donor_profiles enable row level security;
alter table public.bc_patient_profiles enable row level security;
alter table public.bc_institutions enable row level security;
alter table public.bc_blood_stock enable row level security;
alter table public.bc_blood_requests enable row level security;
alter table public.bc_donor_responses enable row level security;
alter table public.bc_screening_records enable row level security;
alter table public.bc_donation_records enable row level security;
alter table public.bc_certificates enable row level security;
alter table public.bc_verification_records enable row level security;
alter table public.bc_notifications enable row level security;
alter table public.bc_reports enable row level security;
alter table public.bc_admin_logs enable row level security;
alter table public.bc_evidence_blobs enable row level security;
alter table public.bc_counters enable row level security;

-- Revoke direct anonymous/authenticated access as defense in depth
revoke all on public.bc_users, public.bc_sessions, public.bc_password_resets,
  public.bc_donor_profiles, public.bc_patient_profiles, public.bc_institutions,
  public.bc_blood_stock, public.bc_blood_requests, public.bc_donor_responses,
  public.bc_screening_records, public.bc_donation_records, public.bc_certificates,
  public.bc_verification_records, public.bc_notifications, public.bc_reports,
  public.bc_admin_logs, public.bc_evidence_blobs, public.bc_counters
from anon, authenticated;

-- Atomic sequence helper (INVOKER; callable only by service_role)
create or replace function public.bc_next_sequence(seq_name text)
returns bigint
language sql
security invoker
set search_path = public
as $$
  insert into public.bc_counters (name, value)
  values (seq_name, 1)
  on conflict (name) do update
    set value = public.bc_counters.value + 1
  returning value;
$$;

revoke all on function public.bc_next_sequence(text) from public, anon, authenticated;
grant execute on function public.bc_next_sequence(text) to service_role;
