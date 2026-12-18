-- Additive preparation only. Deploy period collection and verify legacy coverage before enforcement.
begin;
alter table public.organisations add column paid_through timestamptz;
alter table public.organisation_applications add column paid_through timestamptz;

-- Platform-only exception, independent of plan names, Stripe and paid periods.
alter table public.organisations add column demonstration_access boolean not null default false;
create function public.root_protect_demo_access() returns trigger language plpgsql
security invoker set search_path = '' as $guard$
begin
  if (case when tg_op='INSERT' then new.demonstration_access
           else new.demonstration_access is distinct from old.demonstration_access end)
     and current_user <> 'service_role' then
    raise exception 'Root platform administrator required' using errcode='42501';
  end if;
  return new;
end
$guard$;
revoke all on function public.root_protect_demo_access() from public, anon, authenticated;
create trigger protect_demo_access before insert or update of demonstration_access on public.organisations
for each row execute function public.root_protect_demo_access();

-- A self-service application cannot assert payment or supply provider identifiers.
create policy application_payment_server_only on public.organisation_applications
as restrictive for insert to authenticated,anon with check (
  paid_through is null and paid_at is null and stripe_customer_id is null and stripe_subscription_id is null
);

-- Direct checkout can precede organisation creation. Carry only the matching verified subscription.
create function public.root_copy_paid_period() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  if new.stripe_subscription_id is not null and new.paid_through is null then
    new.paid_through := (select a.paid_through from public.organisation_applications a
      where a.stripe_subscription_id=new.stripe_subscription_id and a.stripe_customer_id=new.stripe_customer_id
      and a.paid_at is not null);
  end if;
  if new.stripe_subscription_id is not null and (new.paid_through is null or new.paid_through <= now()) then
    raise exception 'Verify current paid coverage before workplace setup';
  end if;
  return new;
end $$;
revoke all on function public.root_copy_paid_period() from public,anon,authenticated;
create trigger copy_workplace_paid_period before insert on public.organisations
for each row execute function public.root_copy_paid_period();

-- No caller-supplied dates or account identifiers. End instants are exclusive.
create function public.root_organisation_covered(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organisations o where o.id=org and (
    o.demonstration_access or
    (lower(o.subscription_status)='trial' and o.trial_start is not null
      and o.trial_end > o.trial_start
      and (now() at time zone 'UTC')::date >= o.trial_start
      and (now() at time zone 'UTC')::date < least(o.trial_end,o.trial_start+60))
    or (lower(o.subscription_status) in ('active','trialing','cancelled','canceled','payment_issue','past_due')
      and o.paid_through > now())
  ));
$$;
revoke all on function public.root_organisation_covered(uuid) from public,anon,authenticated;

create function public.root_member_covered(member public.organisation_members) returns boolean
language sql stable security definer set search_path = '' as $$
  select member.user_id=auth.uid() and member.activated_at is not null
    and member.role in ('employee','unit_admin','hr_admin','organisation_admin')
    and public.root_organisation_covered(member.organisation_id)
    and not exists(select from public.organisation_people p where p.organisation_id=member.organisation_id
      and p.organisation_member_id=member.id and p.workforce_status is distinct from 'active');
$$;
revoke all on function public.root_member_covered(public.organisation_members) from public,anon,authenticated;

create function public.root_has_personal_subscription() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select from public.personal_subscriptions s where s.user_id=auth.uid()
    and s.current_period_start <= now() and s.current_period_end > now()
    and ((s.subscription_status in ('active','trialing') and s.subscription_active)
      or s.subscription_status in ('canceled','cancelled')));
$$;
revoke all on function public.root_has_personal_subscription() from public,anon,authenticated;

create function public.root_personal_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (public.root_has_personal_subscription() or exists(
    select from public.organisation_members m where m.user_id=auth.uid() and public.root_member_covered(m)));
$$;
create function public.root_workplace_access(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select from public.organisation_members m where m.user_id=auth.uid()
    and m.organisation_id=org and m.role in ('hr_admin','organisation_admin') and public.root_member_covered(m));
$$;
-- Owner access to billing survives expiry, but never an inactive roster link.
create function public.root_billing_access(org uuid) returns boolean
language sql stable security definer set search_path = '' as $billing$
  select exists(select from public.organisation_members m where m.user_id=auth.uid()
    and m.organisation_id=org and m.role='organisation_admin' and m.activated_at is not null
    and not exists(select from public.organisation_people p where p.organisation_id=org
      and p.organisation_member_id=m.id and p.workforce_status is distinct from 'active'));
$billing$;
revoke all on function public.root_billing_access(uuid) from public,anon;
grant execute on function public.root_billing_access(uuid) to authenticated;
create function public.root_access_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('personal',public.root_has_personal_subscription(),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',o.name,
      'billing',m.role='organisation_admin' and public.root_billing_access(m.organisation_id),
      'covered',public.root_member_covered(m))) from public.organisation_members m
      join public.organisations o on o.id=m.organisation_id where m.user_id=auth.uid()),'[]'::jsonb));
$$;
revoke all on function public.root_access_context(),public.root_personal_access(),public.root_workplace_access(uuid) from public,anon;
grant execute on function public.root_access_context(),public.root_personal_access(),public.root_workplace_access(uuid) to authenticated;
commit;
