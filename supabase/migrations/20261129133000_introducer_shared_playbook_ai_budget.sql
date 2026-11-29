-- Isolated Preview-only: all billable Playbook dictation and plan rewrites
-- reserve from the same £10 monthly estimate as Realtime Voice. Every paid
-- request must reserve under the SAME global advisory lock (707052,1).
-- Failed/uncertain operations remain conservatively reserved.
create table if not exists public.professional_introducer_ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  grant_id uuid not null,
  kind text not null check (kind in ('playbook_transcription','playbook_review')),
  reserved_cost_gbp numeric(14,6) not null check (reserved_cost_gbp > 0),
  status text not null default 'reserved' check (status in ('reserved','completed','failed')),
  created_at timestamptz not null default statement_timestamp(),
  finished_at timestamptz
);
create index if not exists introducer_ai_usage_month on public.professional_introducer_ai_usage(created_at);
create index if not exists introducer_ai_usage_user on public.professional_introducer_ai_usage(user_id,created_at);
alter table public.professional_introducer_ai_usage enable row level security;
revoke all on public.professional_introducer_ai_usage from public, anon, authenticated;
grant select,insert,update on public.professional_introducer_ai_usage to service_role;

create or replace function public.reserve_professional_introducer_ai_operation(
 p_user_id uuid, p_grant_id uuid, p_kind text
) returns table(allowed boolean, denial_reason text, reservation_id uuid)
language plpgsql volatile security invoker
set search_path = pg_catalog, public
as $$
declare
 v_now timestamptz := statement_timestamp();
 v_month_start timestamptz;
 v_policy public.professional_introducer_voice_policy%rowtype;
 v_reserved numeric(14,6);
 v_total numeric(14,6);
 v_id uuid;
begin
 if p_user_id is null or p_grant_id is null or p_kind not in ('playbook_transcription','playbook_review') then
   return query select false, 'invalid_request'::text, null::uuid; return;
 end if;
 perform pg_advisory_xact_lock(707052,1);
 perform pg_advisory_xact_lock(707053,hashtext(p_user_id::text));
 select * into v_policy from public.professional_introducer_voice_policy where singleton is true;
 if not found or v_policy.enabled is not true or v_policy.monthly_budget_gbp <= 0
    or v_policy.server_termination_ready is not true then
   return query select false, 'voice_policy_disabled'::text,null::uuid; return;
 end if;
 if v_policy.usd_per_gbp is null or v_policy.usd_per_gbp <= 0
    or v_policy.fx_period <> date_trunc('month', v_now at time zone 'Europe/London')::date
    or coalesce(nullif(btrim(v_policy.fx_source), ''),'') = '' then
   return query select false,'monthly_fx_rate_unconfigured'::text,null::uuid; return;
 end if;
 if not exists (
   select 1 from public.professional_introducer_demo_access g
   where g.id=p_grant_id and g.user_id=p_user_id
    and g.voice_coach_enabled is true and g.revoked_at is null
    and g.expires_at>v_now and g.demo_organisation_id is not null
 ) then
   return query select false,'grant_inactive'::text,null::uuid; return;
 end if;
 if (select count(*) from public.professional_introducer_ai_usage a
     where a.user_id=p_user_id and a.created_at>v_now-interval '24 hours') >= 12 then
   return query select false,'daily_ai_limit'::text,null::uuid; return;
 end if;
 -- Conservative GBP reservation per bounded request; retains allowance
 -- even on ambiguous provider outcomes, preventing optimistic overspend.
 v_reserved := case when p_kind='playbook_transcription' then 0.20 else 0.25 end;
 v_month_start := date_trunc('month',v_now at time zone 'Europe/London') at time zone 'Europe/London';
 select coalesce(sum(u.reserved_cost_gbp),0) into v_total
 from public.professional_introducer_voice_usage u
 where u.started_at>=v_month_start and u.termination_status <> 'creation_failed';
 v_total := v_total + (select coalesce(sum(a.reserved_cost_gbp),0)
  from public.professional_introducer_ai_usage a where a.created_at>=v_month_start);
 if v_total + v_reserved > v_policy.monthly_budget_gbp then
   return query select false,'project_estimated_budget'::text,null::uuid; return;
 end if;
 insert into public.professional_introducer_ai_usage(user_id,grant_id,kind,reserved_cost_gbp)
 values(p_user_id,p_grant_id,p_kind,v_reserved) returning id into v_id;
 return query select true,null::text,v_id;
end;
$$;
revoke all on function public.reserve_professional_introducer_ai_operation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_professional_introducer_ai_operation(uuid,uuid,text) to service_role;

create or replace function public.finish_professional_introducer_ai_operation(
 p_reservation_id uuid, p_user_id uuid, p_status text
) returns boolean language plpgsql volatile security invoker
set search_path = pg_catalog,public as $$
begin
 if p_reservation_id is null or p_user_id is null or p_status not in ('completed','failed') then return false; end if;
 update public.professional_introducer_ai_usage
 set status=p_status,finished_at=statement_timestamp()
 where id=p_reservation_id and user_id=p_user_id and status='reserved';
 return found;
end;
$$;
revoke all on function public.finish_professional_introducer_ai_operation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.finish_professional_introducer_ai_operation(uuid,uuid,text) to service_role;

-- Replace voice reservation transaction to include both cost categories.
create or replace function public.reserve_professional_introducer_voice_session(
  p_user_id uuid,
  p_grant_id uuid
) returns table (
  allowed boolean,
  denial_reason text,
  max_session_seconds integer,
  reserved_cost_usd numeric,
  reserved_cost_gbp numeric,
  project_budget_used_gbp numeric,
  project_monthly_budget_gbp numeric,
  alert_threshold_percent integer,
  reservation_id uuid,
  planned_session_seconds integer,
  completion_grace_seconds integer,
  warning_before_seconds integer
)
language plpgsql
volatile
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_policy public.professional_introducer_voice_policy%rowtype;
  v_grant public.professional_introducer_demo_access%rowtype;
  v_max_seconds integer;
  v_planned_seconds integer;
  v_completion_grace_seconds integer;
  v_warning_before_seconds integer;
  v_user_limit integer;
  v_reserve_usd numeric(14, 6);
  v_reserve_gbp numeric(14, 6);
  v_budget_used_gbp numeric(14, 6);
  v_month_start timestamptz;
  v_reservation_id uuid;
begin
  if p_user_id is null or p_grant_id is null then
    return query select false, 'invalid_request'::text, null::integer, null::numeric, null::numeric, null::numeric, null::numeric, null::integer, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;

  -- Fixed global-before-user ordering prevents deadlocks. Both locks are
  -- transaction scoped and cover the subsequent checks and reservation.
  perform pg_advisory_xact_lock(707052, 1);
  perform pg_advisory_xact_lock(707053, hashtext(p_user_id::text));
  delete from public.professional_introducer_voice_denials d
    where d.occurred_at < v_now - interval '30 days';

  select * into v_policy
  from public.professional_introducer_voice_policy p
  where p.singleton is true;
  if not found or v_policy.enabled is not true or v_policy.monthly_budget_gbp <= 0 then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'voice_policy_disabled');
    return query select false, 'voice_policy_disabled'::text, null::integer, null::numeric, null::numeric,
      null::numeric, coalesce(v_policy.monthly_budget_gbp, 0)::numeric, coalesce(v_policy.alert_threshold_percent, 80)::integer, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;
  if v_policy.server_termination_ready is not true then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'voice_termination_not_ready');
    return query select false, 'voice_termination_not_ready'::text, null::integer, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;
  v_month_start := date_trunc('month', v_now at time zone 'Europe/London') at time zone 'Europe/London';
  if v_policy.usd_per_gbp is null or v_policy.usd_per_gbp <= 0
    or v_policy.fx_period <> date_trunc('month', v_now at time zone 'Europe/London')::date
    or coalesce(nullif(btrim(v_policy.fx_source), ''), '') = '' then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'monthly_fx_rate_unconfigured');
    return query select false, 'monthly_fx_rate_unconfigured'::text, null::integer, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;

  select * into v_grant
  from public.professional_introducer_demo_access g
  where g.id = p_grant_id and g.user_id = p_user_id
    and g.voice_coach_enabled is true and g.revoked_at is null
    and g.expires_at > v_now and g.demo_organisation_id is not null;
  if not found then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'grant_inactive');
    return query select false, 'grant_inactive'::text, null::integer, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;

  v_user_limit := coalesce(v_grant.voice_sessions_per_24h_override, v_policy.default_sessions_per_24h);
  v_planned_seconds := coalesce(v_grant.voice_max_session_seconds_override, v_policy.default_max_session_seconds);
  v_completion_grace_seconds := v_policy.completion_grace_seconds;
  v_warning_before_seconds := v_policy.warning_before_seconds;
  v_max_seconds := v_planned_seconds + (2 * v_completion_grace_seconds);
  if v_planned_seconds < 300 or v_max_seconds > 3600 or v_warning_before_seconds >= v_planned_seconds then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'session_duration_policy_invalid');
    return query select false, 'session_duration_policy_invalid'::text, null::integer, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, null::integer, null::integer, null::integer;
    return;
  end if;
  if v_user_limit <= 0 then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'user_allocation_disabled');
    return query select false, 'user_allocation_disabled'::text, v_max_seconds, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, v_planned_seconds, v_completion_grace_seconds, v_warning_before_seconds;
    return;
  end if;

  delete from public.professional_introducer_voice_usage u
  where u.started_at < v_now - interval '30 days'
    and (u.provider_call_id is null or u.terminated_at is not null);

  if exists (
    select 1 from public.professional_introducer_voice_usage u
    where u.user_id = p_user_id
      and u.termination_status <> 'creation_failed'
      and u.terminated_at is null
      and (u.provider_call_id is not null or u.session_expires_at > v_now
        or (u.termination_status = 'awaiting_call_id' and u.termination_last_error = 'provider_call_id_pending'))
  ) then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'active_session');
    return query select false, 'active_session'::text, v_max_seconds, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, v_planned_seconds, v_completion_grace_seconds, v_warning_before_seconds;
    return;
  end if;

  if (select count(*) from public.professional_introducer_voice_usage u
      where u.user_id = p_user_id and u.started_at > v_now - interval '24 hours'
        and u.termination_status <> 'creation_failed') >= v_user_limit then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'user_daily_limit');
    return query select false, 'user_daily_limit'::text, v_max_seconds, null::numeric, null::numeric,
      null::numeric, v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, v_planned_seconds, v_completion_grace_seconds, v_warning_before_seconds;
    return;
  end if;

  v_reserve_usd := round((v_max_seconds::numeric / 60) * v_policy.estimated_cost_per_minute_usd, 6);
  v_reserve_gbp := ceil((v_reserve_usd * (1 + v_policy.fx_safety_margin_percent::numeric / 100) / v_policy.usd_per_gbp) * 1000000) / 1000000;
  select coalesce(sum(u.reserved_cost_gbp), 0)::numeric(14, 6) into v_budget_used_gbp
  from public.professional_introducer_voice_usage u
  where u.started_at >= v_month_start
    and u.termination_status <> 'creation_failed';

  v_budget_used_gbp := v_budget_used_gbp + (
    select coalesce(sum(a.reserved_cost_gbp), 0)
    from public.professional_introducer_ai_usage a
    where a.created_at >= v_month_start
  );

  if v_budget_used_gbp + v_reserve_gbp > v_policy.monthly_budget_gbp then
    insert into public.professional_introducer_voice_denials(user_id, grant_id, denial_reason)
      values (p_user_id, p_grant_id, 'project_estimated_budget');
    return query select false, 'project_estimated_budget'::text, v_max_seconds, v_reserve_usd, v_reserve_gbp, v_budget_used_gbp,
      v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, null::uuid, v_planned_seconds, v_completion_grace_seconds, v_warning_before_seconds;
    return;
  end if;

  insert into public.professional_introducer_voice_usage
    (user_id, grant_id, started_at, planned_session_expires_at, session_expires_at, provider_hard_expires_at, reserved_cost_usd, reserved_cost_gbp)
  values (p_user_id, p_grant_id, v_now,
    v_now + make_interval(secs => v_planned_seconds),
    v_now + make_interval(secs => v_planned_seconds + v_completion_grace_seconds),
    v_now + make_interval(secs => v_max_seconds), v_reserve_usd, v_reserve_gbp)
  returning id into v_reservation_id;

  v_budget_used_gbp := v_budget_used_gbp + v_reserve_gbp;
  return query select true, null::text, v_max_seconds, v_reserve_usd, v_reserve_gbp, v_budget_used_gbp,
    v_policy.monthly_budget_gbp, v_policy.alert_threshold_percent, v_reservation_id,
    v_planned_seconds, v_completion_grace_seconds, v_warning_before_seconds;
end;
$$;

