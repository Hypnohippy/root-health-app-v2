-- Apply only after verified paid-period reconciliation and compatible webhook deployment.
begin;
do $preflight$
begin
  if exists(select from public.organisations where not demonstration_access and lower(subscription_status) in ('active','trialing')
    and (paid_through is null or paid_through<=now()))
    or exists(select from public.personal_subscriptions where subscription_active
      and subscription_status in ('active','trialing') and
      (current_period_start is null or current_period_start>now() or current_period_end is null or current_period_end<=now()))
    or exists(select from public.organisation_applications where paid_at is not null and stripe_subscription_id is not null
      and paid_through is null) then
    raise exception 'Stop: reconcile existing paid coverage before enforcement';
  end if;
end $preflight$;

create or replace function public.has_organisation_reporting_access(p_organisation_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select public.root_workplace_access(p_organisation_id);
$$;
create or replace function public.is_explicit_organisation_admin(requested_organisation_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.organisation_members m where m.user_id=auth.uid()
    and m.organisation_id=requested_organisation_id and m.role='organisation_admin' and public.root_member_covered(m));
$$;
create function public.root_member_access(org uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.organisation_members m where m.user_id=auth.uid()
    and m.organisation_id=org and public.root_member_covered(m));
$$;
revoke all on function public.root_member_access(uuid) from public,anon;
grant execute on function public.root_member_access(uuid) to authenticated;

-- Additional AND conditions only. Existing owner and role policies remain mandatory.
do $policies$
declare t text;
begin
  foreach t in array array['profiles','journal_entries','body_signals','mind_entries','wellbeing_assessments',
    'voice_sessions','playbook_entries','playbook_entry_versions','playbook_tracker_entries',
    'intervention_outcomes','root_measurements','coach_signals'] loop
    execute format('create policy current_personal_coverage on public.%I as restrictive for all to authenticated
      using ((select public.root_personal_access())) with check ((select public.root_personal_access()))',t);
  end loop;
  foreach t in array array['organisation_actions','organisation_learning_reviews','organisation_hr_activity',
    'organisation_intervention_deliveries','organisation_intervention_feedback_tallies','organisation_people',
    'organisation_hr_invites'] loop
    execute format('create policy current_workplace_coverage on public.%I as restrictive for all to authenticated
      using (public.root_workplace_access(organisation_id)) with check (public.root_workplace_access(organisation_id))',t);
  end loop;
  foreach t in array array['organisation_units','organisation_profiles','organisation_intervention_reflections'] loop
    execute format('create policy current_member_coverage on public.%I as restrictive for all to authenticated
      using (public.root_member_access(organisation_id)) with check (public.root_member_access(organisation_id))',t);
  end loop;
end $policies$;

-- These existing security-definer RPCs bypass table RLS. Keep their original signatures,
-- grants, identity and narrower role checks; prepend one guard at their outer BEGIN.
do $guards$
declare r record; fn regprocedure; original text; body text; guarded text;
begin
  for r in select * from (values
    ('organisation_workforce_context(uuid)','root_workplace_access','p_organisation_id'),
    ('transfer_organisation_admin(uuid)','is_explicit_organisation_admin','(select organisation_id from public.organisation_members where id=target_membership_id)'),
    ('intervention_reflection_aggregate(uuid)','root_workplace_access','p_organisation_id'),
    ('record_intervention_delivery(uuid,date,date,text,text,text,integer,text)','root_workplace_access','(select organisation_id from public.organisation_actions where id=p_action_id)'),
    ('record_intervention_feedback_tally(uuid,integer,integer,integer,integer)','root_workplace_access','(select organisation_id from public.organisation_actions where id=p_action_id)'),
    ('submit_intervention_reflection(uuid,text)','root_member_access','(select organisation_id from public.organisation_actions where id=p_action_id)'),
    ('intervention_reflection_candidate(uuid)','root_member_access','p_organisation_id'),
    ('update_workforce_membership_profile(uuid,text,text,uuid)','root_member_access','p_organisation_id'),
    ('submit_workplace_assessment(text,uuid,jsonb,text)','root_member_access','p_organisation_id'),
    ('join_workforce_organisation(uuid,text)','root_organisation_covered','p_organisation_id'),
    ('accept_workforce_invitation(text,uuid,text)','root_organisation_covered','p_org'),
    ('accept_hr_invitation(uuid)','root_organisation_covered','(select organisation_id from public.organisation_hr_invites where token=p_token)')
  ) as guards(signature,gate,argument) loop
    fn := ('public.'||r.signature)::regprocedure;
    select pg_get_functiondef(oid),prosrc into strict original,body from pg_proc where oid=fn and prosecdef;
    guarded := regexp_replace(body,'(?in)^[[:blank:]]*begin[[:blank:]]*\r?$',
      format(E'begin\n  if auth.uid() is null or public.%I(%s) is not true then raise exception ''Organisation access denied'' using errcode=''42501''; end if;',r.gate,r.argument));
    if guarded=body or position(body in original)=0 then raise exception 'Unexpected RPC definition: %',fn; end if;
    execute replace(original,body,guarded);
  end loop;
end $guards$;
commit;
