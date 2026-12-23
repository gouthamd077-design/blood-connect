-- BloodConnect Restructuring Migration (Module 20)
-- Purely additive: preserves every existing table, column, and row.
-- All tables keep RLS enabled with anon/authenticated revoked (server-only via service_role).

alter table public.bc_users
  add column if not exists language text not null default 'en',
  add column if not exists photo_url text;

alter table public.bc_donor_profiles
  add column if not exists weekly_confirmed_at timestamptz,
  add column if not exists preferred_radius_km integer not null default 25,
  add column if not exists language text not null default 'en';

alter table public.bc_blood_requests
  add column if not exists confirmed_units integer not null default 0,
  add column if not exists hybrid_phase text not null default 'hospital_verification';

alter table public.bc_donation_camps
  add column if not exists camp_type text not null default 'hospital',
  add column if not exists capacity integer,
  add column if not exists registered_count integer not null default 0;

create table if not exists public.bc_stock_confirmations (
  id text primary key,
  request_id text references public.bc_blood_requests(id) on delete set null,
  institution_id text not null,
  institution_name text not null,
  requester_uid text not null references public.bc_users(uid) on delete cascade,
  blood_group text not null,
  blood_component text not null default 'whole_blood',
  units_requested integer not null default 1,
  confirmed_units integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'partial', 'unavailable')),
  notes text,
  responded_by_uid text,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bc_camp_registrations (
  id text primary key,
  camp_id text not null references public.bc_donation_camps(id) on delete cascade,
  user_uid text not null references public.bc_users(uid) on delete cascade,
  attendee_name text not null,
  attendee_phone text,
  qr_token text not null unique,
  status text not null default 'registered' check (status in ('registered', 'attended', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (camp_id, user_uid)
);

create table if not exists public.bc_saved_banks (
  id text primary key,
  user_uid text not null references public.bc_users(uid) on delete cascade,
  bank_id text not null,
  bank_name text not null,
  district text,
  state text,
  created_at timestamptz not null default now(),
  unique (user_uid, bank_id)
);

alter table public.bc_stock_confirmations enable row level security;
alter table public.bc_camp_registrations enable row level security;
alter table public.bc_saved_banks enable row level security;

revoke all on table public.bc_stock_confirmations from anon, authenticated;
revoke all on table public.bc_camp_registrations from anon, authenticated;
revoke all on table public.bc_saved_banks from anon, authenticated;

grant select, insert, update, delete on table public.bc_stock_confirmations to service_role;
grant select, insert, update, delete on table public.bc_camp_registrations to service_role;
grant select, insert, update, delete on table public.bc_saved_banks to service_role;

create index if not exists idx_bc_stock_confirmations_inst on public.bc_stock_confirmations (institution_id, status);
create index if not exists idx_bc_camp_reg_user on public.bc_camp_registrations (user_uid, status);
create index if not exists idx_bc_saved_banks_user on public.bc_saved_banks (user_uid);
