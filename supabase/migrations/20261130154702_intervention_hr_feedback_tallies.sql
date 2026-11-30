-- HR-reported, mutually exclusive aggregate feedback counts for a delivered workshop.
-- Not sourced from individual employee reflections and never a wellbeing-effect score.
create table if not exists public.organisation_intervention_feedback_tallies (
 action_id uuid primary key references public.organisation_actions(id) on delete cascade,
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 useful_and_applicable integer not null check (useful_and_applicable >= 0),
 would_use_later integer not null check (would_use_later >= 0),
 not_relevant integer not null check (not_relevant >= 0),
 unsure integer not null check (unsure >= 0),
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists organisation_intervention_feedback_tallies_org_idx
 on public.organisation_intervention_feedback_tallies(organisation_id);
alter table public.organisation_intervention_feedback_tallies enable row level security;
create policy organisation_intervention_feedback_tallies_hr_read
on public.organisation_intervention_feedback_tallies
for select to authenticated using (
 exists (
  select 1 from public.organisation_members m
  join public.organisation_actions a on a.id=action_id
  where m.organisation_id=organisation_intervention_feedback_tallies.organisation_id
    and m.user_id=(select auth.uid())
    and m.role in ('organisation_admin','hr_admin')
    and a.organisation_id=organisation_intervention_feedback_tallies.organisation_id
    and a.type='intervention'
 )
);
revoke all on public.organisation_intervention_feedback_tallies from public,anon,authenticated;
grant select on public.organisation_intervention_feedback_tallies to authenticated;

-- An atomic, explicitly confirmed write, bound to the HR user's organisation
-- and the recorded delivery. No service role or manual client-side bypass.
create or replace function public.record_intervention_feedback_tally(
 p_action_id uuid, p_useful integer, p_future integer, p_not_relevant integer,
 p_unsure integer
) returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare
 chosen public.organisation_actions%rowtype;
 delivery public.organisation_intervention_deliveries%rowtype;
 total bigint;
begin
 if auth.uid() is null then
  raise exception 'Authentication required' using errcode='42501';
 end if;
 select * into chosen from public.organisation_actions
 where id=p_action_id for update;
 if chosen.id is null or chosen.type<>'intervention'
   or not exists (
    select 1 from public.organisation_members m
    where m.organisation_id=chosen.organisation_id
     and m.user_id=auth.uid() and m.role in ('organisation_admin','hr_admin')
   ) then
  raise exception 'Not authorised' using errcode='42501';
 end if;
 select * into delivery from public.organisation_intervention_deliveries d
 where d.action_id=p_action_id and d.organisation_id=chosen.organisation_id;
 if delivery.action_id is null or delivery.delivery_status not in ('delivered','partially_delivered')
   or chosen.completed_date is null or delivery.attendance_count is null then
  raise exception 'Confirmed delivery and attendance are required';
 end if;
 if p_useful is null or p_future is null or p_not_relevant is null or p_unsure is null
   or p_useful<0 or p_future<0 or p_not_relevant<0 or p_unsure<0
   or p_useful>100000 or p_future>100000 or p_not_relevant>100000 or p_unsure>100000 then
  raise exception 'Feedback must contain non-negative whole-number counts';
 end if;
 total:=p_useful::bigint+p_future::bigint+p_not_relevant::bigint+p_unsure::bigint;
 if total>delivery.attendance_count then
  raise exception 'Feedback counts cannot exceed actual attendance';
 end if;
 insert into public.organisation_intervention_feedback_tallies
  (action_id,organisation_id,useful_and_applicable,would_use_later,not_relevant,
   unsure,recorded_by)
 values (chosen.id,chosen.organisation_id,p_useful,p_future,p_not_relevant,
   p_unsure,auth.uid())
 on conflict(action_id) do update set
  useful_and_applicable=excluded.useful_and_applicable,
  would_use_later=excluded.would_use_later,
  not_relevant=excluded.not_relevant,
  unsure=excluded.unsure,
  recorded_by=auth.uid(),
  updated_at=now();
end $$;
revoke all on function public.record_intervention_feedback_tally(uuid,integer,integer,integer,integer)
 from public,anon;
grant execute on function public.record_intervention_feedback_tally(uuid,integer,integer,integer,integer)
 to authenticated;
