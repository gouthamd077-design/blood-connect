-- BloodConnect Migration: Add per-component blood stock (`component_stocks` JSONB)
-- and support Random Donor Platelets (`rdp`) and Single Donor Platelets (`sdp`).
--
-- Security: RLS remains enabled on all tables; anon/authenticated stay revoked.
-- Zero stock values are fabricated — `component_stocks` defaults to NULL (unreported).

alter table public.bc_blood_stock
  add column if not exists component_stocks jsonb;

comment on column public.bc_blood_stock.component_stocks is
  'Optional per-component unit counts keyed by whole_blood, prbc, ffp, rdp, sdp, cryoprecipitate. NULL means unreported.';

-- Safely add/widen blood_component check constraint on bc_blood_requests if one exists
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
    and pg_get_constraintdef(con.oid) ilike '%blood_component%';
  if cname is not null then
    execute format('alter table public.bc_blood_requests drop constraint %I', cname);
  end if;
end $$;

alter table public.bc_blood_requests
  add constraint bc_blood_requests_component_check
  check (blood_component in (
    'whole_blood',
    'prbc',
    'ffp',
    'rdp',
    'sdp',
    'platelets',
    'cryoprecipitate',
    'other',
    'not_sure'
  ));
