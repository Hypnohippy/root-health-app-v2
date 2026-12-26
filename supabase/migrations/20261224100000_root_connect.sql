begin;
-- Local proposal only. The server verifies the Root administrator on each call.
create table public.root_connections (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations,
 provider text not null check(provider='google-sheets'),
 config jsonb not null, header_hash text not null,
 approved_by uuid not null, approved_at timestamptz not null default now(),
 fee_pence integer not null check(fee_pence=49500),
 revision integer not null default 0,
 last_success timestamptz, last_error text, through_date date,
 daily_by uuid, daily_zone text, next_run timestamptz, last_attempt timestamptz,
 disconnected_at timestamptz, disconnected_by uuid,
 unique(organisation_id,id)
);
create unique index root_connect_live_file on public.root_connections ((config->>'file')) where disconnected_at is null;
alter table public.root_connections enable row level security;
revoke all on public.root_connections from public,anon,authenticated,service_role;
grant select on public.root_connections to service_role;
alter table public.organisation_business_measurements add column connection_id uuid,
 add foreign key(organisation_id,connection_id) references public.root_connections(organisation_id,id);
create index root_connect_history on public.organisation_business_measurements(connection_id) where connection_id is not null;
create index root_connect_due on public.root_connections(next_run) where next_run is not null;

-- Only a private worker may claim a due run. A crashed worker's lease expires.
create function public.root_connect_due() returns jsonb language sql security definer set search_path='' as $$
 with due as (
   select id from public.root_connections
   where next_run<=now() and daily_by is not null and disconnected_at is null
     and provider='google-sheets' and public.root_organisation_covered(organisation_id)
   order by next_run,id limit 1 for update skip locked
 ), claimed as (
   update public.root_connections c set next_run=now()+interval '30 minutes',
     revision=revision+1,last_attempt=now()
   from due where c.id=due.id
   returning c.id,c.organisation_id,c.config,c.revision,c.daily_by
 ) select to_jsonb(claimed) from claimed;
$$;
revoke all on function public.root_connect_due() from public,anon,authenticated;
grant execute on function public.root_connect_due() to service_role;

create function public.root_connect_run(org uuid, actor uuid, op text, cid uuid, expected integer,
 cfg jsonb, header text, entries jsonb, fee integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 c public.root_connections; r record; prior public.organisation_business_measurements;
 added integer:=0; amended integer:=0; unchanged integer:=0; latest date;
begin
 if actor is null or op is null or op not in ('preview','apply','disconnect','failed','schedule','pause','daily') then raise exception 'Invalid operation'; end if;
 perform 1 from public.organisations where id=org for update;
 if not found then raise exception 'Unknown organisation'; end if;
 if cid is not null then
   select * into c from public.root_connections where organisation_id=org and id=cid and disconnected_at is null for update;
   if not found or c.revision is distinct from expected then raise exception 'Stale connection'; end if;
   if op='disconnect' then
     update public.root_connections set disconnected_at=now(),disconnected_by=actor,next_run=null,revision=revision+1 where id=cid;
     return jsonb_build_object('disconnected',true);
   elsif op='pause' then
     update public.root_connections set next_run=null,revision=revision+1 where id=cid;
     return jsonb_build_object('paused',true);
   elsif op='schedule' then
     if public.root_organisation_covered(org) is not true or not exists(
       select from pg_catalog.pg_timezone_names where name=cfg->>'zone'
     ) then raise exception 'Coverage or time zone invalid'; end if;
     update public.root_connections set daily_by=actor,daily_zone=cfg->>'zone',
       next_run=(((now() at time zone (cfg->>'zone'))::date+1)+time '06:00') at time zone (cfg->>'zone'),
       revision=revision+1 where id=cid;
     return jsonb_build_object('scheduled',true);
   elsif op='failed' then
     update public.root_connections set last_error='Review required' where id=cid;
     return jsonb_build_object('failed',true);
   end if;
   if op='daily' then
     if c.next_run is null or c.daily_by is distinct from actor then raise exception 'Stale connection';end if;
     op:='apply';
   end if;
   if c.config is distinct from cfg or c.header_hash is distinct from header then raise exception 'Mapping changed'; end if;
 elsif op not in ('apply','preview') or fee is distinct from 49500 then raise exception 'Approval required';
 end if;
 if public.root_organisation_covered(org) is not true then raise exception 'Coverage required'; end if;
 if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) not between 1 and 3000
   or cfg->>'file' is null or header is null then raise exception 'Invalid batch'; end if;
 if exists(select from public.root_connections x where x.config->>'file'=cfg->>'file'
   and (x.organisation_id<>org or (x.disconnected_at is null and x.id is distinct from cid)))
   then raise exception 'File already assigned'; end if;
 if cid is null and op='apply' then
   insert into public.root_connections(organisation_id,provider,config,header_hash,approved_by,fee_pence)
     values(org,'google-sheets',cfg,header,actor,fee) returning * into c;
 end if;
 if cid is not null and exists(
   select from public.organisation_business_measurements m where m.connection_id=cid and m.replaced_at is null
   and not exists(select from jsonb_to_recordset(entries) as x(measure text,period_start date,period_end date)
   where (m.measure,m.period_start,m.period_end)=(x.measure,x.period_start,x.period_end)))
 then raise exception 'Missing prior periods'; end if;
 for r in select * from jsonb_to_recordset(entries) as x(measure text,period_start date,period_end date,measured_on date,amount numeric)
 loop
   if r.measured_on>current_date or r.amount<>round(r.amount,2) or not ((cfg->'columns') ? r.measure)
     then raise exception 'Invalid measurement'; end if;
   latest:=greatest(latest,r.period_end);
   select * into prior from public.organisation_business_measurements m where m.organisation_id=org and m.measure=r.measure
     and m.replaced_at is null and m.period_start<=r.period_end and m.period_end>=r.period_start;
   if found then
     if cid is null or prior.connection_id is distinct from cid or prior.period_start<>r.period_start or prior.period_end<>r.period_end
       then raise exception 'Coverage conflict'; end if;
     if prior.amount=r.amount and prior.measured_on=r.measured_on then unchanged:=unchanged+1;continue;end if;
     amended:=amended+1;
     if op='apply' then update public.organisation_business_measurements set replaced_at=now() where id=prior.id;end if;
   else added:=added+1;
   end if;
   if op='apply' then
     insert into public.organisation_business_measurements(organisation_id,measure,period_start,period_end,measured_on,amount,
       source,created_by,connection_id,supersedes,reason)
     values(org,r.measure,r.period_start,r.period_end,r.measured_on,r.amount,
       case when prior.id is null then 'spreadsheet' else 'correction' end,actor,c.id,prior.id,
       case when prior.id is not null then 'Google Sheets amendment' end);
   end if;
 end loop;
 if op='apply' then
   update public.root_connections set last_success=now(),last_error=null,through_date=latest,revision=revision+1,
     next_run=case when next_run is not null then (((now() at time zone daily_zone)::date+1)+time '06:00') at time zone daily_zone end
     where id=c.id;
 end if;
 return jsonb_build_object('added',added,'amended',amended,'unchanged',unchanged,'through',latest);
end $$;
revoke all on function public.root_connect_run(uuid,uuid,text,uuid,integer,jsonb,text,jsonb,integer) from public,anon,authenticated;
grant execute on function public.root_connect_run(uuid,uuid,text,uuid,integer,jsonb,text,jsonb,integer) to service_role;
commit;
