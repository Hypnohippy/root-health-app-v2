-- Isolated Introducer Preview only. Written Root Coach joins the existing
-- shared £10/month Voice + Playbook allowance; this does not change its cap.
alter table public.professional_introducer_ai_usage
  drop constraint if exists professional_introducer_ai_usage_kind_check;
alter table public.professional_introducer_ai_usage
  add constraint professional_introducer_ai_usage_kind_check
  check (kind in ('playbook_transcription','playbook_review','workplace_ask_root','root_coach'));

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
  if p_user_id is null or p_grant_id is null or p_kind is null
    or p_kind not in ('playbook_transcription','playbook_review','workplace_ask_root','root_coach') then
    return query select false, 'invalid_request'::text, null::uuid; return;
  end if;

  -- Preserve the global-before-user lock order used by Voice and Playbook.
  perform pg_advisory_xact_lock(707052,1);
  perform pg_advisory_xact_lock(707053,hashtext(p_user_id::text));
  select * into v_policy from public.professional_introducer_voice_policy where singleton is true;
  if not found or v_policy.enabled is not true or v_policy.monthly_budget_gbp <= 0
    or v_policy.server_termination_ready is not true then
    return query select false, 'voice_policy_disabled'::text, null::uuid; return;
  end if;
  if v_policy.usd_per_gbp is null or v_policy.usd_per_gbp <= 0
    or v_policy.fx_period <> date_trunc('month', v_now at time zone 'Europe/London')::date
    or coalesce(nullif(btrim(v_policy.fx_source), ''), '') = '' then
    return query select false, 'monthly_fx_rate_unconfigured'::text, null::uuid; return;
  end if;
  if not exists (
    select 1 from public.professional_introducer_demo_access g
    where g.id = p_grant_id and g.user_id = p_user_id
      and (g.voice_coach_enabled is true or p_kind = 'root_coach')
      and g.revoked_at is null and g.expires_at > v_now
      and g.demo_organisation_id is not null
  ) then
    return query select false, 'grant_inactive'::text, null::uuid; return;
  end if;
  if (select count(*) from public.professional_introducer_ai_usage a
      where a.user_id = p_user_id and a.created_at > v_now - interval '24 hours') >= 12 then
    return query select false, 'daily_ai_limit'::text, null::uuid; return;
  end if;

  -- Keep the existing conservative per-request reserves and add a bounded
  -- estimate for a capped written Coach request. Failed requests stay counted.
  v_reserved := case
    when p_kind = 'playbook_transcription' then 0.20
    when p_kind = 'playbook_review' then 0.25
    else 0.30
  end;
  v_month_start := date_trunc('month', v_now at time zone 'Europe/London') at time zone 'Europe/London';
  select coalesce(sum(u.reserved_cost_gbp), 0)::numeric(14,6) into v_total
    from public.professional_introducer_voice_usage u
    where u.started_at >= v_month_start and u.termination_status <> 'creation_failed';
  v_total := v_total + (
    select coalesce(sum(a.reserved_cost_gbp), 0)::numeric(14,6)
    from public.professional_introducer_ai_usage a where a.created_at >= v_month_start
  );
  if v_total + v_reserved > v_policy.monthly_budget_gbp then
    return query select false, 'project_estimated_budget'::text, null::uuid; return;
  end if;
  insert into public.professional_introducer_ai_usage(user_id, grant_id, kind, reserved_cost_gbp)
    values (p_user_id, p_grant_id, p_kind, v_reserved) returning id into v_id;
  return query select true, null::text, v_id;
end;
$$;
revoke all on function public.reserve_professional_introducer_ai_operation(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_professional_introducer_ai_operation(uuid,uuid,text) to service_role;
