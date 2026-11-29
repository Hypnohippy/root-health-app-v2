-- Isolated Introducer Preview only. Human-confirmed demonstration actions,
-- never employer production actions. Service role may write after grant auth.
create table if not exists public.professional_introducer_demo_actions (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.professional_introducer_demo_access(id) on delete cascade,
  user_id uuid not null,
  organisation_id uuid not null references public.organisations(id),
  title text not null check(length(btrim(title)) between 1 and 200),
  type text not null default 'action_plan' check(type in ('action_plan','intervention','decision')),
  status text not null default 'planned' check(status in ('planned','in_progress','in_review','completed','cancelled')),
  rationale text not null default '' check(length(rationale)<=4000),
  evidence_summary text not null default '' check(length(evidence_summary)<=4000),
  expected_outcome text not null default '' check(length(expected_outcome)<=4000),
  success_measure text not null default '' check(length(success_measure)<=4000),
  owner text not null default '' check(length(owner)<=200),
  review_date date,
  source_question text not null default '' check(length(source_question)<=1000),
  created_at timestamptz not null default now(),
  constraint demo_action_scope unique (id,grant_id,user_id)
);
create index if not exists introducer_demo_actions_history on public.professional_introducer_demo_actions(grant_id,user_id,created_at desc);
alter table public.professional_introducer_demo_actions enable row level security;
revoke all on public.professional_introducer_demo_actions from public,anon,authenticated;
grant select,insert,update on public.professional_introducer_demo_actions to service_role;
