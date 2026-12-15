-- Focused V2 private-data and organisation-boundary repair.
-- Stage A installs guarded functions while existing table permissions remain unchanged.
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

create or replace function public.private_context_owned(p_profile_key text, p_organisation_id uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null and p_profile_key is not null and case
    when p_organisation_id is null then
      -- Unscoped records cannot be attributed safely when a key belongs to
      -- another identity or to an unlinked legacy membership.
      (exists (select 1 from public.profiles p where p.profile_key=p_profile_key and p.user_id=auth.uid())
       or exists (select 1 from public.organisation_members m where m.profile_key=p_profile_key
         and m.organisation_id is null and m.user_id=auth.uid()))
      and not exists (select 1 from public.profiles p where p.profile_key=p_profile_key and p.user_id is distinct from auth.uid())
      and not exists (select 1 from public.organisation_members m where m.profile_key=p_profile_key and m.user_id is distinct from auth.uid())
    else
      -- An explicitly scoped record needs a unique membership in that organisation.
      exists (select 1 from public.organisation_members m where m.profile_key=p_profile_key
        and m.organisation_id=p_organisation_id and m.user_id=auth.uid())
      and not exists (select 1 from public.organisation_members m where m.profile_key=p_profile_key
        and m.organisation_id=p_organisation_id and m.user_id is distinct from auth.uid())
  end;
$$;
revoke all on function public.private_context_owned(text, uuid) from public, anon;
grant execute on function public.private_context_owned(text, uuid) to authenticated;

create or replace function public.has_organisation_reporting_access(p_organisation_id uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.organisation_members m
    where m.organisation_id = p_organisation_id and m.user_id = auth.uid()
      and m.role in ('organisation_admin', 'hr_admin')
  );
$$;
revoke all on function public.has_organisation_reporting_access(uuid) from public, anon;
grant execute on function public.has_organisation_reporting_access(uuid) to authenticated;

-- Public organisation-code lookup exposes only the fields used to join.
create or replace function public.organisation_public_join_details(p_code text)
returns table (id uuid, name text, organisation_code text)
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select o.id, o.name, o.organisation_code
  from public.organisations o
  where o.organisation_code = upper(btrim(p_code))
    and length(btrim(coalesce(p_code, ''))) between 3 and 64
  limit 1;
$$;
revoke all on function public.organisation_public_join_details(text) from public;
grant execute on function public.organisation_public_join_details(text) to anon, authenticated;

-- Existing non-invitation employee join is retained, but its organisation code,
-- confirmed Auth identity, and protected role are checked in one transaction.
create or replace function public.join_workforce_organisation(p_organisation_id uuid, p_code text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare actor uuid := auth.uid(); verified_email text; org public.organisations%rowtype;
  membership public.organisation_members%rowtype;
begin
  select lower(btrim(u.email)) into verified_email from auth.users u
    where u.id = actor and u.email_confirmed_at is not null;
  if actor is null or verified_email is null then
    raise exception 'A verified signed-in email is required' using errcode = '42501';
  end if;
  select * into org from public.organisations
    where id = p_organisation_id and organisation_code = upper(btrim(p_code));
  if not found then raise exception 'Organisation code does not match'; end if;
  select * into membership from public.organisation_members
    where organisation_id = org.id and user_id = actor for update;
  if found then
    return jsonb_build_object('membership', jsonb_build_object('id',membership.id,'organisation_id',membership.organisation_id,
      'user_id',membership.user_id,'profile_key',membership.profile_key,'email',membership.email,'name',membership.name,
      'department',membership.department,'role',membership.role));
  end if;
  if exists (select 1 from public.organisation_members m where m.organisation_id = org.id
      and lower(btrim(m.email)) = verified_email) then
    raise exception 'An existing membership needs administrator review' using errcode = '42501';
  end if;
  insert into public.organisation_members(organisation_id,user_id,profile_key,email,name,department,role,invited_at,activated_at,created_at)
    values(org.id,actor,gen_random_uuid()::text,verified_email,
      coalesce(nullif(btrim(auth.jwt()->'user_metadata'->>'name'),''),nullif(btrim(auth.jwt()->'user_metadata'->>'full_name'),'')),
      null,'employee',now(),now(),now()) returning * into membership;
  return jsonb_build_object('membership', jsonb_build_object('id',membership.id,'organisation_id',membership.organisation_id,
    'user_id',membership.user_id,'profile_key',membership.profile_key,'email',membership.email,'name',membership.name,
    'department',membership.department,'role',membership.role));
end;
$$;
revoke all on function public.join_workforce_organisation(uuid, text) from public, anon;
grant execute on function public.join_workforce_organisation(uuid, text) to authenticated;

-- Only the authenticated member can update their own employee profile fields;
-- role, identity, and activation state are immutable through this RPC.
create or replace function public.update_workforce_membership_profile(
  p_organisation_id uuid, p_name text, p_department text, p_organisation_unit_id uuid
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare actor uuid := auth.uid(); membership public.organisation_members%rowtype;
begin
  if actor is null or length(coalesce(p_name,'')) > 200 or length(coalesce(p_department,'')) > 200 then
    raise exception 'Invalid profile update' using errcode = '42501';
  end if;
  if p_organisation_unit_id is not null and not exists (select 1 from public.organisation_units u
      where u.id=p_organisation_unit_id and u.organisation_id=p_organisation_id and u.active) then
    raise exception 'Organisation unit is unavailable';
  end if;
  update public.organisation_members set name=nullif(btrim(p_name),''), department=nullif(btrim(p_department),''),
      organisation_unit_id=p_organisation_unit_id
    where organisation_id=p_organisation_id and user_id=actor
    returning * into membership;
  if not found then raise exception 'Membership is unavailable' using errcode = '42501'; end if;
  return jsonb_build_object('membership',jsonb_build_object('id',membership.id,'organisation_id',membership.organisation_id,
    'user_id',membership.user_id,'profile_key',membership.profile_key,'email',membership.email,'name',membership.name,
    'department',membership.department,'role',membership.role,'organisation_unit_id',membership.organisation_unit_id));
end;
$$;
revoke all on function public.update_workforce_membership_profile(uuid,text,text,uuid) from public, anon;
grant execute on function public.update_workforce_membership_profile(uuid,text,text,uuid) to authenticated;

-- Authenticated employee submission. Employer-facing reports remain anonymous
-- through the existing server aggregation and minimum-group suppression.
create or replace function public.submit_workplace_assessment(
  p_profile_key text, p_organisation_id uuid, p_scores jsonb, p_notes text default ''
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare actor uuid := auth.uid(); member public.organisation_members%rowtype;
  assessment_kind text; score_key text; score_value jsonb; new_id uuid;
begin
  if actor is null then
    raise exception 'A signed-in employee account is required' using errcode = '42501';
  end if;
  if p_organisation_id is null or length(coalesce(p_profile_key,'')) not between 20 and 120
     or jsonb_typeof(p_scores) <> 'object' or length(coalesce(p_notes,'')) > 3000 then
    raise exception 'Assessment submission is invalid';
  end if;
  if (select count(*) from jsonb_object_keys(p_scores)) <> 7 then
    raise exception 'Assessment submission is invalid';
  end if;
  for score_key, score_value in select key, value from jsonb_each(p_scores) loop
    if score_key not in ('stress_score','sleep_score','recovery_score','energy_score','mood_score','focus_score','burnout_score')
       or jsonb_typeof(score_value) <> 'number'
       or (score_value #>> '{}') !~ '^(10|[0-9])$' then
      raise exception 'Assessment score is invalid';
    end if;
  end loop;
  select * into member from public.organisation_members m
    where m.organisation_id=p_organisation_id and m.profile_key=p_profile_key and m.role='employee'
      and m.activated_at is not null for update;
  if not found or member.user_id is distinct from actor then
    raise exception 'Assessment identity could not be verified' using errcode='42501';
  end if;
  if exists(select 1 from public.wellbeing_assessments a where a.organisation_id=p_organisation_id
       and a.profile_key=p_profile_key and a.assessment_type='baseline') then assessment_kind:='checkin';
  else assessment_kind:='baseline'; end if;
  insert into public.wellbeing_assessments(profile_key,organisation_id,assessment_type,stress_score,sleep_score,
      recovery_score,energy_score,mood_score,focus_score,burnout_score,notes)
    values(p_profile_key,p_organisation_id,assessment_kind,
      (p_scores->>'stress_score')::integer,(p_scores->>'sleep_score')::integer,
      (p_scores->>'recovery_score')::integer,(p_scores->>'energy_score')::integer,
      (p_scores->>'mood_score')::integer,(p_scores->>'focus_score')::integer,
      (p_scores->>'burnout_score')::integer,nullif(btrim(p_notes),'')) returning id into new_id;
  if assessment_kind='baseline' then
    update public.organisation_members set baseline_completed_at=coalesce(baseline_completed_at,now())
      where id=member.id;
  end if;
  return jsonb_build_object('id',new_id,'assessment_type',assessment_kind);
end;
$$;
-- Stage A preserves pre-existing EXECUTE grants; the function itself requires auth.uid().
grant execute on function public.submit_workplace_assessment(text,uuid,jsonb,text) to authenticated;

-- HR invitation acceptance changes membership only after the signed-in,
-- email-confirmed account matches the invitation. The browser cannot choose a role.
create or replace function public.accept_hr_invitation(p_token uuid)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare actor uuid := auth.uid(); verified_email text; invite public.organisation_hr_invites%rowtype;
  membership public.organisation_members%rowtype;
begin
  select lower(btrim(u.email)) into verified_email from auth.users u
    where u.id=actor and u.email_confirmed_at is not null;
  if actor is null or verified_email is null then
    raise exception 'A verified signed-in email is required' using errcode='42501';
  end if;
  select * into invite from public.organisation_hr_invites where token=p_token for update;
  if not found or lower(btrim(invite.email)) is distinct from verified_email
     or invite.status in ('accepted','revoked') or invite.expires_at <= now()
     or invite.role <> 'hr_admin' then
    raise exception 'HR invitation is unavailable or does not match this account' using errcode='42501';
  end if;
  if not exists (select 1 from public.organisation_members issuer
      where issuer.organisation_id=invite.organisation_id and issuer.user_id=invite.invited_by
        and issuer.role in ('organisation_admin','hr_admin')) then
    raise exception 'The invitation issuer no longer has organisation administration access' using errcode='42501';
  end if;
  select * into membership from public.organisation_members m
    where m.organisation_id=invite.organisation_id and m.user_id=actor for update;
  if not found then
    if exists (select 1 from public.organisation_members m where m.organisation_id=invite.organisation_id
        and lower(btrim(m.email))=verified_email and m.user_id is distinct from actor) then
      raise exception 'An existing membership needs administrator review' using errcode='42501';
    end if;
    insert into public.organisation_members(organisation_id,user_id,profile_key,email,name,department,role,
        organisation_unit_id,invited_at,activated_at,created_at)
      values(invite.organisation_id,actor,gen_random_uuid()::text,verified_email,
        coalesce(nullif(btrim(auth.jwt()->'user_metadata'->>'name'),''),nullif(btrim(auth.jwt()->'user_metadata'->>'full_name'),'')),
        'HR','hr_admin',invite.organisation_unit_id,invite.created_at,now(),now()) returning * into membership;
  elsif membership.role='employee' then
    update public.organisation_members set role='hr_admin',
      department=coalesce((select u.name from public.organisation_units u where u.id=invite.organisation_unit_id
        and u.organisation_id=invite.organisation_id),membership.department,'HR'),
      organisation_unit_id=invite.organisation_unit_id,activated_at=coalesce(activated_at,now())
      where id=membership.id returning * into membership;
  elsif membership.role not in ('hr_admin','organisation_admin') then
    raise exception 'This membership cannot accept HR access' using errcode='42501';
  end if;
  update public.organisation_hr_invites set status='accepted',accepted_at=now() where id=invite.id;
  return jsonb_build_object('membership',jsonb_build_object('id',membership.id,'organisation_id',membership.organisation_id,
    'user_id',membership.user_id,'profile_key',membership.profile_key,'email',membership.email,'name',membership.name,
    'department',membership.department,'role',membership.role,'organisation_unit_id',membership.organisation_unit_id));
end;
$$;
revoke all on function public.accept_hr_invitation(uuid) from public, anon;
grant execute on function public.accept_hr_invitation(uuid) to authenticated;


commit;
