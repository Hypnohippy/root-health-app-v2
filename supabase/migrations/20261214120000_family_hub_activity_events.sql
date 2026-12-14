begin;

create table public.professional_introducer_hub_activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  access_grant_id uuid not null references public.professional_introducer_demo_access(id) on delete restrict,
  event_type text not null check (event_type in (
    'session_started', 'topic_explored', 'guidance_requested',
    'support_requested', 'learning_interest', 'paid_webinar_interest'
  )),
  topic_id text null check (topic_id is null or topic_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  format_id text null check (format_id is null or format_id in ('self_guided', 'group_session', 'webinar', 'paid_webinar')),
  request_category text null check (request_category is null or request_category in ('client_conversation', 'workplace_wellbeing', 'presenting', 'other')),
  request_text text null check (request_text is null or char_length(btrim(request_text)) between 4 and 500),
  dedupe_key text null check (dedupe_key is null or dedupe_key ~ '^session:[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  created_at timestamptz not null default now(),
  constraint professional_introducer_hub_activity_event_shape check (
    (event_type = 'session_started' and dedupe_key is not null and topic_id is null and format_id is null and request_category is null and request_text is null)
    or (event_type = 'topic_explored' and dedupe_key is null and topic_id is not null and format_id is null and request_category is null and request_text is null)
    or (event_type = 'guidance_requested' and dedupe_key is null and topic_id is not null and format_id is null and request_category is null and request_text is null)
    or (event_type = 'learning_interest' and dedupe_key is null and topic_id is not null and format_id in ('self_guided', 'group_session', 'webinar') and request_category is null and request_text is null)
    or (event_type = 'paid_webinar_interest' and dedupe_key is null and topic_id is not null and format_id = 'paid_webinar' and request_category is null and request_text is null)
    or (event_type = 'support_requested' and dedupe_key is null and topic_id is null and format_id is null and request_category is not null and request_text is not null)
  )
);

create unique index professional_introducer_hub_activity_session_dedupe
  on public.professional_introducer_hub_activity_events (access_grant_id, dedupe_key)
  where event_type = 'session_started';
create index professional_introducer_hub_activity_partner_date
  on public.professional_introducer_hub_activity_events (user_id, access_grant_id, created_at desc);
create index professional_introducer_hub_activity_network_interest
  on public.professional_introducer_hub_activity_events (event_type, topic_id, format_id, created_at desc);

alter table public.professional_introducer_hub_activity_events enable row level security;
revoke all on table public.professional_introducer_hub_activity_events from public, anon, authenticated;
revoke all on table public.professional_introducer_hub_activity_events from service_role;
grant select, insert on table public.professional_introducer_hub_activity_events to service_role;

comment on table public.professional_introducer_hub_activity_events is
  'Disclosed, proportionate Partner Hub activity. Access only through server handlers that verify the Supabase Auth user, pilot allowlist, and active demonstration grant. Never store exercise answers, clipboard contents, employee data, or page-navigation history.';
comment on column public.professional_introducer_hub_activity_events.request_text is
  'A short, deliberately submitted consultant support request. UI instructs the consultant not to include employer, employee, health, or identifying details.';
comment on column public.professional_introducer_hub_activity_events.dedupe_key is
  'For session_started only, one coarse event per grant per UTC date; repeated Hub page loads do not inflate activity.';

commit;
