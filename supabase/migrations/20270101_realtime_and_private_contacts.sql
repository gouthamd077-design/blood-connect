-- BloodConnect Migration: Real-time publication & private contact details table.
-- Security: RLS enabled on all tables; anon/authenticated completely revoked.

create table if not exists public.bc_private_contact_details (
  id text primary key,
  request_id text not null references public.bc_blood_requests(id) on delete cascade,
  donor_uid text not null references public.bc_users(uid) on delete cascade,
  requester_uid text not null references public.bc_users(uid) on delete cascade,
  requester_name text not null,
  requester_phone text not null,
  donor_name text not null,
  donor_phone text not null,
  consent_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bc_private_contact_details enable row level security;
revoke all on public.bc_private_contact_details from anon, authenticated;

create index if not exists idx_bc_private_contact_req
  on public.bc_private_contact_details (request_id, donor_uid);

-- Safely add core real-time tables to supabase_realtime publication if it exists
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
      'bc_donor_profiles',
      'bc_blood_requests',
      'bc_donor_responses',
      'bc_notifications',
      'bc_blood_stock',
      'bc_private_contact_details'
    ]
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;
