-- Root Health owns delivery and optional application feedback, independent of Ops.
-- HR can see delivery metadata and privacy-qualified aggregate responses only.
create table if not exists public.organisation_intervention_deliveries (
 action_id uuid primary key references public.organisation_actions(id) on delete cascade,
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 delivery_format text not null check (delivery_format in ('online','in_person')),
 delivered_by text not null check (delivered_by in ('company','root_or_external')),
 delivery_status text not null check (delivery_status in ('delivered','partially_delivered','not_delivered')),
 attendance_count integer check (attendance_count between 0 and 100000),
 coverage text not null check (coverage in ('full','partial','not_confirmed')),
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now(),
 check (delivery_status <> 'not_delivered' or attendance_count is null)
);
create index if not exists organisation_intervention_deliveries_org_idx
 on public.organisation_intervention_deliveries(organisation_id);
alter table public.organisation_intervention_deliveries enable row level security;
create policy organisation_intervention_deliveries_hr_select on public.organisation_intervention_deliveries
 for select to authenticated using (exists (
 select 1 from public.organisation_members m join public.organisation_actions a on a.id=action_id
 where m.organisation_id=organisation_intervention_deliveries.organisation_id
 and m.user_id=(select auth.uid()) and m.role in ('organisation_admin','hr_admin')
 and a.organisation_id=organisation_intervention_deliveries.organisation_id and a.type='intervention'));
create policy organisation_intervention_deliveries_hr_insert on public.organisation_intervention_deliveries
 for insert to authenticated with check (
 recorded_by=(select auth.uid()) and exists (
 select 1 from public.organisation_members m join public.organisation_actions a on a.id=action_id
 where m.organisation_id=organisation_intervention_deliveries.organisation_id
 and m.user_id=(select auth.uid()) and m.role in ('organisation_admin','hr_admin')
 and a.organisation_id=organisation_intervention_deliveries.organisation_id and a.type='intervention'));
create policy organisation_intervention_deliveries_hr_update on public.organisation_intervention_deliveries
 for update to authenticated using (exists (
 select 1 from public.organisation_members m join public.organisation_actions a on a.id=action_id
 where m.organisation_id=organisation_intervention_deliveries.organisation_id
 and m.user_id=(select auth.uid()) and m.role in ('organisation_admin','hr_admin')
 and a.organisation_id=organisation_intervention_deliveries.organisation_id and a.type='intervention'))
 with check (recorded_by=(select auth.uid()) and exists (
 select 1 from public.organisation_members m join public.organisation_actions a on a.id=action_id
 where m.organisation_id=organisation_intervention_deliveries.organisation_id
 and m.user_id=(select auth.uid()) and m.role in ('organisation_admin','hr_admin')
 and a.organisation_id=organisation_intervention_deliveries.organisation_id and a.type='intervention'));
revoke all on public.organisation_intervention_deliveries from public, anon, authenticated;
grant select,insert,update on public.organisation_intervention_deliveries to authenticated;

create table if not exists public.organisation_intervention_reflections (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 action_id uuid not null references public.organisation_actions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 response text not null check(response in ('used','not_yet','not_useful','did_not_attend')),
 recorded_at timestamptz not null default now(),
 unique(action_id,user_id)
);
create index if not exists organisation_intervention_reflections_org_idx
 on public.organisation_intervention_reflections(organisation_id,action_id);
alter table public.organisation_intervention_reflections enable row level security;
-- Employees can only see their own optional response; HR cannot inspect individual entries.
create policy organisation_intervention_reflections_own_select on public.organisation_intervention_reflections
 for select to authenticated using(user_id=(select auth.uid()));
-- No direct INSERT grant. Private submissions go through a membership-checking,
-- rate-limited security-definer function and are never exposed to HR as rows.
revoke all on public.organisation_intervention_reflections from public, anon, authenticated;
grant select on public.organisation_intervention_reflections to authenticated;

-- Security definer used only for aggregate-only reporting; explicit HR membership is enforced.
-- Suppress *all* counts when any response category would contain 1-4 people.
create or replace function public.intervention_reflection_aggregate(p_organisation_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists (
  select 1 from public.organisation_members m
  where m.organisation_id=p_organisation_id and m.user_id=auth.uid()
  and m.role in ('organisation_admin','hr_admin')
 ) then
  raise exception 'Not authorised' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'action_id',q.action_id,'total',q.total,
   'used',q.used,'not_yet',q.not_yet,'not_useful',q.not_useful,
   'did_not_attend',q.did_not_attend
 )), '[]'::jsonb) into result
 from (
  select action_id,count(*)::integer total,
   count(*) filter(where response='used')::integer used,
   count(*) filter(where response='not_yet')::integer not_yet,
   count(*) filter(where response='not_useful')::integer not_useful,
   count(*) filter(where response='did_not_attend')::integer did_not_attend
  from public.organisation_intervention_reflections
  where organisation_id=p_organisation_id
  group by action_id
  having count(*)>=5
   and (count(*) filter(where response='used')=0 or count(*) filter(where response='used')>=5)
   and (count(*) filter(where response='not_yet')=0 or count(*) filter(where response='not_yet')>=5)
   and (count(*) filter(where response='not_useful')=0 or count(*) filter(where response='not_useful')>=5)
   and (count(*) filter(where response='did_not_attend')=0 or count(*) filter(where response='did_not_attend')>=5)
 ) q;
 return result;
end $$;
revoke all on function public.intervention_reflection_aggregate(uuid) from public,anon;
grant execute on function public.intervention_reflection_aggregate(uuid) to authenticated;

-- Only an authenticated HR admin of the SAME organisation can confirm delivery.
-- The action and delivery metadata update atomically.
create or replace function public.record_intervention_delivery(
 p_action_id uuid, p_date date, p_review date, p_format text,
 p_provider text, p_status text, p_attendance integer, p_coverage text)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare selected public.organisation_actions%rowtype;
begin
 select * into selected from public.organisation_actions where id=p_action_id for update;
 if auth.uid() is null or selected.id is null or selected.type<>'intervention'
    or not exists(select 1 from public.organisation_members m
       where m.organisation_id=selected.organisation_id and m.user_id=auth.uid()
       and m.role in ('organisation_admin','hr_admin')) then
  raise exception 'Not authorised' using errcode='42501';
 end if;
 if selected.status='cancelled' or selected.completed_date is not null then
  raise exception 'Delivery already closed; use the correction process';
 end if;
 if p_date is null or p_date>current_date or p_date<selected.start_date
   or p_review is null or p_review<=p_date
   or p_format not in ('online','in_person')
   or p_provider not in ('company','root_or_external')
   or p_status not in ('delivered','partially_delivered','not_delivered')
   or p_coverage not in ('full','partial','not_confirmed')
   or p_attendance<0 or p_attendance>100000
   or (p_status='not_delivered' and p_attendance is not null)
   or (p_status='delivered' and p_attendance is null) then
  raise exception 'Invalid intervention delivery record';
 end if;
 update public.organisation_actions set completed_date=p_date,review_date=p_review,
   status=case when p_status='not_delivered' then 'cancelled' else 'in_review' end,
   outcome_status=case when p_status='not_delivered' then 'inconclusive' else 'pending' end
   where id=p_action_id and organisation_id=selected.organisation_id;
 insert into public.organisation_intervention_deliveries
   (action_id,organisation_id,delivery_format,delivered_by,delivery_status,
    attendance_count,coverage,recorded_by)
 values(p_action_id,selected.organisation_id,p_format,p_provider,p_status,
    p_attendance,p_coverage,auth.uid());
end $$;
revoke all on function public.record_intervention_delivery(uuid,date,date,text,text,text,integer,text) from public,anon;
grant execute on function public.record_intervention_delivery(uuid,date,date,text,text,text,integer,text) to authenticated;

-- Called after a successful normal employee check-in. Never provides names,
-- contact details, health scores or per-person attendance to the employer.
create or replace function public.intervention_reflection_candidate(p_organisation_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select jsonb_build_object('action_id',a.id,'title',left(a.title,120))
 into result
 from public.organisation_actions a
 join public.organisation_intervention_deliveries d on d.action_id=a.id
 join public.organisation_members m on m.organisation_id=a.organisation_id and m.user_id=auth.uid()
 where a.organisation_id=p_organisation_id
 and a.completed_date is not null and a.status in ('in_review','completed')
 and current_date between a.completed_date+7 and a.completed_date+60
 and d.delivery_status in ('delivered','partially_delivered')
 and exists(select 1 from public.wellbeing_assessments wa
    where wa.organisation_id=a.organisation_id and wa.profile_key=m.profile_key
      and wa.assessment_type='checkin' and wa.created_at>=now()-interval '2 hours'
      and wa.created_at::date>=a.completed_date)
 and not exists(select 1 from public.organisation_intervention_reflections f
    where f.action_id=a.id and f.user_id=auth.uid())
 order by a.completed_date desc,a.id desc limit 1;
 return result;
end $$;
revoke all on function public.intervention_reflection_candidate(uuid) from public,anon;
grant execute on function public.intervention_reflection_candidate(uuid) to authenticated;

create or replace function public.submit_intervention_reflection(p_action_id uuid,p_response text)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
declare selected public.organisation_actions%rowtype;
begin
 if auth.uid() is null or p_response not in ('used','not_yet','not_useful','did_not_attend')
 then raise exception 'Invalid optional reflection' using errcode='42501'; end if;
 select * into selected from public.organisation_actions a where a.id=p_action_id;
 if selected.id is null or not exists(
   select 1 from public.organisation_members m
   join public.organisation_intervention_deliveries d on d.action_id=p_action_id
   where m.organisation_id=selected.organisation_id and m.user_id=auth.uid()
   and d.delivery_status in ('delivered','partially_delivered')
   and selected.completed_date is not null
   and selected.status in ('in_review','completed')
   and current_date between selected.completed_date+7 and selected.completed_date+60
   and exists(select 1 from public.wellbeing_assessments wa
       where wa.organisation_id=selected.organisation_id and wa.profile_key=m.profile_key
       and wa.assessment_type='checkin' and wa.created_at>=now()-interval '2 hours'
       and wa.created_at::date>=selected.completed_date)
 ) then raise exception 'Reflection not available' using errcode='42501'; end if;
 insert into public.organisation_intervention_reflections(organisation_id,action_id,user_id,response)
 values(selected.organisation_id,p_action_id,auth.uid(),p_response);
end $$;
revoke all on function public.submit_intervention_reflection(uuid,text) from public,anon;
grant execute on function public.submit_intervention_reflection(uuid,text) to authenticated;
