begin;

create table public.partner_success_relationship_action_events (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null,
  introducer_id uuid not null references public.organisation_introducers(id) on delete restrict,
  event_type text not null check (event_type in (
    'follow_up', 'guidance_provided', 'supportive_conversation', 'training_discussion', 'conversation_arranged',
    'support_completed', 'no_action_required', 'partner_request_resolved'
  )),
  source_demo_activity_id uuid null,
  summary text not null check (char_length(btrim(summary)) between 4 and 500),
  owner text not null check (char_length(btrim(owner)) between 1 and 80),
  due_at timestamptz null,
  actor_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint partner_success_resolve_source_check check (
    (event_type = 'partner_request_resolved' and source_demo_activity_id is not null)
    or (event_type <> 'partner_request_resolved' and source_demo_activity_id is null)
  )
);

create index partner_success_actions_introducer_created
  on public.partner_success_relationship_action_events (introducer_id, created_at desc);
create index partner_success_actions_action_created
  on public.partner_success_relationship_action_events (action_id, created_at desc);
create unique index partner_success_actions_one_resolution
  on public.partner_success_relationship_action_events (introducer_id, source_demo_activity_id)
  where event_type = 'partner_request_resolved';

alter table public.partner_success_relationship_action_events enable row level security;
revoke all on table public.partner_success_relationship_action_events from public, anon, authenticated;
revoke all on table public.partner_success_relationship_action_events from service_role;
grant select, insert on table public.partner_success_relationship_action_events to service_role;

comment on table public.partner_success_relationship_action_events is
  'Append-only, Root-admin-only relationship support actions. Does not modify introducer agreements, onboarding, referral attribution, or commission records. Keep notes proportionate and free of employer, employee, health, or other sensitive personal information.';
comment on column public.partner_success_relationship_action_events.source_demo_activity_id is
  'Optional UUID of a verified Introducer Demo support or guidance request event; no cross-project foreign key is possible.';
comment on column public.partner_success_relationship_action_events.action_id is
  'Logical action identifier; follow-up completion is appended as a new event using the same ID. Existing records are never updated or deleted.';

commit;
