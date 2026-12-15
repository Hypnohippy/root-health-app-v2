-- Focused V2 private-data and organisation-boundary repair.
-- Stage C removes broad access after the compatible application is deployed and verified.
-- The Introducer Demo is a separate Supabase project and is not affected.
begin;

do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.organisation_members') is null
     or to_regclass('public.organisations') is null
     or to_regclass('public.wellbeing_assessments') is null then
    raise exception 'RLS containment migration blocked: required V2 ownership schema is missing';
  end if;
end;
$$;

-- Drop the broad legacy policies on only the eight reviewed tables.
do $$
declare policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('journal_entries','mind_entries','organisation_members',
        'wellbeing_assessments','body_signals','organisations','proposal_requests','voice_sessions')
  loop
    execute format('drop policy %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end;
$$;

alter table public.journal_entries enable row level security;
alter table public.mind_entries enable row level security;
alter table public.body_signals enable row level security;
alter table public.voice_sessions enable row level security;
alter table public.wellbeing_assessments enable row level security;
alter table public.organisation_members enable row level security;
alter table public.organisations enable row level security;
alter table public.proposal_requests enable row level security;

-- Private personal evidence: authenticated owner only. Orphaned and legacy rows
-- without a verified Auth-to-profile/membership mapping intentionally fail closed.
do $$
declare table_name text; ownership_scope text;
begin
  foreach table_name in array array['journal_entries','mind_entries','body_signals','voice_sessions','wellbeing_assessments'] loop
    -- Production body_signals is personal-only and has no organisation_id.
    -- All other reviewed evidence tables carry an organisation_id column.
    ownership_scope := case when table_name = 'body_signals' then 'null::uuid' else 'organisation_id' end;
    -- Clear legacy whole-table grants before restoring only owner-scoped CRUD.
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', table_name);
    execute format('grant all on table public.%I to service_role', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.private_context_owned(profile_key, %s))', table_name || '_owner_select', table_name, ownership_scope);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.private_context_owned(profile_key, %s))', table_name || '_owner_insert', table_name, ownership_scope);
    execute format('create policy %I on public.%I for update to authenticated using (public.private_context_owned(profile_key, %s)) with check (public.private_context_owned(profile_key, %s))', table_name || '_owner_update', table_name, ownership_scope, ownership_scope);
    execute format('create policy %I on public.%I for delete to authenticated using (public.private_context_owned(profile_key, %s))', table_name || '_owner_delete', table_name, ownership_scope);
  end loop;
end;
$$;

-- Organisation records may be read by an authenticated member of that same
-- organisation. Membership and billing changes are performed by authorised
-- server workflows, never by arbitrary browser writes.
revoke all on table public.organisations from public, anon, authenticated;
grant select on table public.organisations to authenticated;
grant all on table public.organisations to service_role;
create policy organisations_member_read on public.organisations
  for select to authenticated using (
    exists (select 1 from public.organisation_members m
      where m.organisation_id = organisations.id and m.user_id = auth.uid())
  );

revoke all on table public.organisation_members from public, anon, authenticated;
grant select on table public.organisation_members to authenticated;
grant all on table public.organisation_members to service_role;
create policy organisation_members_self_or_admin_read on public.organisation_members
  for select to authenticated using (
    user_id = auth.uid() or public.has_organisation_reporting_access(organisation_id)
  );

-- Proposal intake remains available to the public, but is write-only and bounded.
revoke all on table public.proposal_requests from public, anon, authenticated;
grant insert on table public.proposal_requests to anon, authenticated;
grant all on table public.proposal_requests to service_role;
create policy proposal_requests_validated_public_insert on public.proposal_requests
  for insert to anon, authenticated with check (
    length(coalesce(initiative, '')) <= 2000
    and length(coalesce(workshop_title, '')) <= 300
    and length(coalesce(audience, '')) <= 500
    and length(coalesce(duration, '')) <= 100
    and length(coalesce(delivery_preference, '')) <= 300
    and length(coalesce(notes, '')) <= 5000
    and length(coalesce(location, '')) <= 500
    and length(coalesce(estimated_investment, '')) <= 100
    and length(coalesce(notify_email, '')) <= 320
  );


-- Anonymous and public execution are removed after the compatibility release is live.
revoke all on function public.submit_workplace_assessment(text,uuid,jsonb,text) from public, anon;
grant execute on function public.submit_workplace_assessment(text,uuid,jsonb,text) to authenticated;

commit;
