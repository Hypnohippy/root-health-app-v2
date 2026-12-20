begin;
create extension if not exists btree_gist;
-- Existing reviews remain evidence with unknown coverage. Never infer their periods.
create table public.organisation_business_measurements (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id),
 measure text not null check(measure in ('sickness_days','departures','agency_spend','overtime_hours','vacancies','headcount')),
 period_start date not null, period_end date not null, measured_on date not null,
 amount numeric(16,2) not null check(amount >= 0 and amount < 'Infinity'::numeric),
 unit text generated always as (case measure when 'sickness_days' then 'days' when 'agency_spend' then 'GBP'
   when 'overtime_hours' then 'hours' when 'vacancies' then 'posts' else 'people' end) stored,
 source text not null check(source in ('manual','spreadsheet','correction')),
 created_by uuid not null default auth.uid(), created_at timestamptz not null default now(),
 supersedes uuid unique references public.organisation_business_measurements(id),
 reason text, replaced_at timestamptz,
 exclude using gist(organisation_id with =,measure with =,daterange(period_start,period_end,'[]') with &&) where (replaced_at is null),
 check(period_start <= period_end and period_end <= measured_on and isfinite(measured_on) and isfinite(period_start)),
 check(measure not in ('departures','vacancies') or amount=trunc(amount)),
 check(measure <> 'vacancies' or period_start=period_end),
 check(supersedes is null or (reason is not null and length(trim(reason)) between 1 and 240))
);
create index business_active on public.organisation_business_measurements(organisation_id,measure,period_end) where replaced_at is null;
create table public.organisation_business_cost_assumptions (
 id bigint generated always as identity primary key,
 organisation_id uuid not null references public.organisations(id),
 effective_on date not null check(isfinite(effective_on)),
 sickness numeric(12,2) check(sickness between 0 and 9999999999.99),
 departure numeric(12,2) check(departure between 0 and 9999999999.99),
 overtime numeric(12,2) check(overtime between 0 and 9999999999.99),
 created_by uuid not null default auth.uid(), created_at timestamptz not null default now()
);
create index business_cost_history on public.organisation_business_cost_assumptions(organisation_id,effective_on,id);
-- Keep the adoption marker outside general organisation update grants.
create table public.organisation_business_calendar (
 organisation_id uuid primary key references public.organisations(id),
 root_adoption_date date, financial_month integer not null default 4 check(financial_month between 1 and 12),
 updated_by uuid not null default auth.uid(), updated_at timestamptz not null default now()
);
alter table public.organisation_business_calendar enable row level security;
revoke all on public.organisation_business_calendar from public,anon,authenticated,service_role;
alter table public.organisation_business_measurements enable row level security;
alter table public.organisation_business_cost_assumptions enable row level security;
revoke all on public.organisation_business_measurements,public.organisation_business_cost_assumptions from public,anon,authenticated,service_role;

-- Only this transaction writes the ledger. Serialise writes per employer, including imports.
create function public.record_business_periods(org uuid, entries jsonb, settings jsonb default null)
returns integer language plpgsql security definer set search_path='' as $$
declare
 r record; n integer:=0; prior uuid; adoption date;
begin
 if auth.uid() is null or public.root_workplace_access(org) is not true then raise insufficient_privilege; end if;
 perform 1 from public.organisations where id=org for update;
 if not found or public.root_workplace_access(org) is not true then raise insufficient_privilege; end if;
 if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries)>3000 then raise exception 'Invalid batch'; end if;
 if settings ? 'adoption' then
   adoption := (settings->>'adoption')::date;
   if adoption > current_date or not isfinite(adoption) then raise exception 'Invalid adoption date'; end if;
   insert into public.organisation_business_calendar(organisation_id,root_adoption_date,financial_month)
   values(org,adoption,(settings->>'financial_month')::int)
   on conflict(organisation_id) do update set root_adoption_date=excluded.root_adoption_date,
    financial_month=excluded.financial_month,updated_by=auth.uid(),updated_at=now();
 end if;
 if settings ? 'effective_on' then
   if (settings->>'effective_on')::date > current_date then raise exception 'Invalid cost date'; end if;
   insert into public.organisation_business_cost_assumptions(organisation_id,effective_on,sickness,departure,overtime)
   values(org,(settings->>'effective_on')::date,(settings->>'sickness')::numeric,
     (settings->>'departure')::numeric,(settings->>'overtime')::numeric);
 end if;
 for r in select * from jsonb_to_recordset(entries) as x(measure text,period_start date,period_end date,measured_on date,
     amount numeric,source text,supersedes uuid,reason text)
 loop
   if r.measured_on > current_date or r.amount<>round(r.amount,2) then raise exception 'Invalid measurement'; end if;
   if r.supersedes is not null then
     update public.organisation_business_measurements set replaced_at=now()
       where organisation_id=org and measure=r.measure and id=r.supersedes and replaced_at is null returning id into prior;
     if not found then raise exception 'Stale correction' using errcode='40001'; end if;
   end if;
   if exists(select from public.organisation_business_measurements where organisation_id=org and measure=r.measure
     and replaced_at is null and period_start<=r.period_end and period_end>=r.period_start)
     then raise exception 'Period already covered' using errcode='23P01'; end if;
   insert into public.organisation_business_measurements(organisation_id,measure,period_start,period_end,measured_on,amount,source,supersedes,reason)
   values(org,r.measure,r.period_start,r.period_end,r.measured_on,r.amount,
     case when r.supersedes is not null then 'correction' when r.source='spreadsheet' then 'spreadsheet' else 'manual' end,
     r.supersedes,case when r.supersedes is not null then r.reason end);
   n:=n+1;
 end loop;
 return n;
end $$;

create function public.business_periods(org uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.root_workplace_access(org) is not true then raise insufficient_privilege; end if;
 return jsonb_build_object(
 'adoption',(select root_adoption_date from public.organisation_business_calendar where organisation_id=org),
 'financial',(select financial_month from public.organisation_business_calendar where organisation_id=org),
 'legacy',coalesce((select jsonb_object_agg(k,jsonb_build_object('value',v,'date',review_date)) from (
   select distinct on(k) k,v,review_date from public.organisation_learning_reviews r
   cross join lateral (values ('sickness_days',sickness_days),('turnover',turnover),('agency_spend',agency_spend),
     ('overtime_hours',overtime_hours),('vacancies',vacancies)) f(k,v)
   where organisation_id=org and v is not null order by k,review_date desc nulls last,created_at desc,id desc
 ) last_values),'{}'),
 'rows',coalesce((select jsonb_agg(to_jsonb(m)-'created_by'-'organisation_id' order by period_end desc,created_at desc)
   from public.organisation_business_measurements m where organisation_id=org),'[]'),
 'costs',coalesce((select jsonb_agg(to_jsonb(c)-'created_by'-'organisation_id' order by effective_on desc,id desc)
   from public.organisation_business_cost_assumptions c where organisation_id=org),'[]'),
 'events',coalesce((select jsonb_agg(jsonb_build_object('title',a.title,'planned',a.start_date,
   'date',case when d.delivery_status in ('delivered','partially_delivered') then a.completed_date end,
   'status',d.delivery_status,'review',a.review_date) order by a.completed_date desc nulls last)
   from public.organisation_actions a left join public.organisation_intervention_deliveries d
   on d.action_id=a.id and d.organisation_id=a.organisation_id where a.organisation_id=org and a.status<>'cancelled'
   and a.start_date is not null),'[]'));
end $$;
revoke all on function public.record_business_periods(uuid,jsonb,jsonb),public.business_periods(uuid) from public,anon,service_role;
grant execute on function public.record_business_periods(uuid,jsonb,jsonb),public.business_periods(uuid) to authenticated;
commit;
