-- Add `on_the_way` donor response status for live donor map markers (orange pin)
alter table public.bc_donor_responses
  drop constraint if exists bc_donor_responses_status_check;

alter table public.bc_donor_responses
  add constraint bc_donor_responses_status_check
  check (status in ('invited', 'accepted', 'on_the_way', 'declined', 'expired'));
