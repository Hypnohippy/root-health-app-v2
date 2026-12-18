begin;
alter table public.organisation_members add column revoked_at timestamptz,
  add column revoked_by uuid, add constraint revocation_pair check ((revoked_at is null)=(revoked_by is null));

create table public.organisation_membership_events (
  id bigint generated always as identity primary key,
  membership_id uuid not null references public.organisation_members(id),
  organisation_id uuid not null, actor_id uuid not null, occurred_at timestamptz not null,
  action text not null, previous_role text not null, resulting_role text not null
);
create index membership_event_history on public.organisation_membership_events(membership_id,occurred_at);
alter table public.organisation_membership_events enable row level security;
revoke all on public.organisation_membership_events from public, anon, authenticated, service_role;

create or replace function public.root_member_covered(member public.organisation_members) returns boolean
language sql stable security definer set search_path = '' as $$
  select member.revoked_at is null and member.user_id=auth.uid() and member.activated_at is not null
    and member.role in ('employee','unit_admin','hr_admin','organisation_admin')
    and public.root_organisation_covered(member.organisation_id)
    and not exists(select from public.organisation_people p where p.organisation_id=member.organisation_id
      and p.organisation_member_id=member.id and p.workforce_status is distinct from 'active');
$$;
revoke all on function public.root_member_covered(public.organisation_members) from public,anon,authenticated;

create or replace function public.root_billing_access(org uuid) returns boolean
language sql stable security definer set search_path = '' as $billing$
  select exists(select from public.organisation_members m where m.user_id=auth.uid()
    and m.organisation_id=org and m.revoked_at is null and m.role='organisation_admin' and m.activated_at is not null
    and not exists(select from public.organisation_people p where p.organisation_id=org
      and p.organisation_member_id=m.id and p.workforce_status is distinct from 'active'));
$billing$;
revoke all on function public.root_billing_access(uuid) from public,anon;
grant execute on function public.root_billing_access(uuid) to authenticated;
create or replace function public.root_access_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('personal',public.root_has_personal_subscription(),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',o.name,
      'billing',m.role='organisation_admin' and public.root_billing_access(m.organisation_id),
      'covered',public.root_member_covered(m))) from public.organisation_members m
      join public.organisations o on o.id=m.organisation_id where m.user_id=auth.uid() and m.revoked_at is null
        and (public.root_member_covered(m) or public.root_billing_access(m.organisation_id))),'[]'::jsonb));
$$;
revoke all on function public.root_access_context(),public.root_personal_access(),public.root_workplace_access(uuid) from public,anon;
grant execute on function public.root_access_context(),public.root_personal_access(),public.root_workplace_access(uuid) to authenticated;

create policy current_organisation_read on public.organisations as restrictive for select to authenticated
  using (public.root_member_access(id) or public.root_billing_access(id));
create policy current_member_read on public.organisation_members as restrictive for select to authenticated
  using (revoked_at is null or public.is_explicit_organisation_admin(organisation_id));

create function public.manage_organisation_membership(p_org uuid,p_member uuid,p_action text,p_revoked_at timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  target public.organisation_members%rowtype;
  changed timestamptz;
begin
  perform 1 from public.organisation_members where organisation_id=p_org and user_id=auth.uid()
    and role='organisation_admin' and revoked_at is null for update;
  if not found or not public.is_explicit_organisation_admin(p_org) then
    raise exception 'Current owner required' using errcode='42501';
  end if;
  select * into target from public.organisation_members where id=p_member and organisation_id=p_org
    and user_id is not null and user_id<>auth.uid() and activated_at is not null
    and role in ('employee','unit_admin','hr_admin') for update;
  if not found or p_action is null or not (
      (p_action='remove_hr' and target.role='hr_admin' and target.revoked_at is null)
      or (p_action='end_membership' and target.revoked_at is null)
      or (p_action='reactivate' and target.revoked_at is not null and target.revoked_at is not distinct from p_revoked_at)
    ) or exists (select from public.organisation_members where organisation_id=p_org
      and user_id=target.user_id and id<>p_member) then
    raise exception 'Membership change unavailable' using errcode='42501';
  end if;
  changed := clock_timestamp();
  update public.organisation_members set role='employee',
    revoked_at=case when p_action='end_membership' then changed end,
    revoked_by=case when p_action='end_membership' then auth.uid() end
    where id=p_member;
  if p_action <> 'remove_hr' then
    update public.organisation_people set workforce_status=case when p_action='reactivate' then 'active' else 'leaver' end
      where organisation_id=p_org and organisation_member_id=p_member;
  end if;
  insert into public.organisation_membership_events(membership_id,organisation_id,actor_id,occurred_at,action,previous_role,resulting_role)
    values(p_member,p_org,auth.uid(),changed,p_action,target.role,'employee');
end $$;
revoke all on function public.manage_organisation_membership(uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.manage_organisation_membership(uuid,uuid,text,timestamptz) to authenticated;

-- Keep the existing join, invitation and transfer procedures and their grants.
-- Stop on unexpected definitions instead of silently skipping a guard.
do $migration$
declare
  patch record; definition text;
begin
  for patch in select * from (values
    ('join_workforce_organisation(uuid,text)','p_organisation_id'),
    ('accept_workforce_invitation(text,uuid,text)','p_org')
  ) as joins(signature,arg) loop
    definition := pg_get_functiondef(('public.'||patch.signature)::regprocedure);
    if position(E'begin\n' in definition)=0 then raise exception 'Unknown join procedure'; end if;
    execute replace(definition,E'begin\n',format($guard$begin
  perform 1 from public.organisation_members where organisation_id=%s and user_id=auth.uid() for update;
  if exists(select from public.organisation_members where organisation_id=%s and user_id=auth.uid() and revoked_at is not null)
    then raise exception 'Owner reactivation required' using errcode='42501'; end if;
$guard$,patch.arg,patch.arg));
  end loop;
  for patch in select * from (values
    ('accept_hr_invitation(uuid)','and issuer.role in', $guard$and issuer.revoked_at is null and issuer.activated_at is not null
        and not exists(select from public.organisation_people p where p.organisation_member_id=issuer.id
          and p.organisation_id=issuer.organisation_id and p.workforce_status is distinct from 'active')
        and issuer.role in$guard$),
    ('accept_hr_invitation(uuid)','elsif membership.role=''employee'' then',$guard$elsif membership.revoked_at is not null or exists (
      select from public.organisation_membership_events e where e.membership_id=membership.id
      and (invite.created_at is null or e.occurred_at>=invite.created_at)) then
    raise exception 'Current invitation required' using errcode='42501';
  elsif membership.role='employee' then$guard$),
    ('transfer_organisation_admin(uuid)','where user_id = current_user_id',$guard$where user_id = current_user_id and revoked_at is null
    and organisation_id=(select t.organisation_id from public.organisation_members t where t.id=target_membership_id)$guard$),
    ('transfer_organisation_admin(uuid)','limit 1;', 'limit 1 for update;'),
    ('transfer_organisation_admin(uuid)','if target_membership.user_id is null then',$guard$if target_membership.revoked_at is not null or target_membership.activated_at is null or exists(
    select from public.organisation_people p where p.organisation_member_id=target_membership.id
      and p.organisation_id=current_membership.organisation_id and p.workforce_status is distinct from 'active')
    or target_membership.user_id is null then$guard$),
    ('organisation_workforce_context(uuid)','on m.id = p.organisation_member_id','on m.revoked_at is null and m.id = p.organisation_member_id'),
    ('organisation_workforce_context(uuid)','from public.organisation_members where organisation_id = p_organisation_id','from public.organisation_members where revoked_at is null and organisation_id = p_organisation_id')
  ) as guards(signature,anchor,replacement) loop
    definition := pg_get_functiondef(('public.'||patch.signature)::regprocedure);
    if position(patch.anchor in definition)=0 then raise exception 'Unexpected definition for %',patch.signature; end if;
    execute replace(definition,patch.anchor,patch.replacement);
  end loop;
end $migration$;
notify pgrst, 'reload schema';
commit;
