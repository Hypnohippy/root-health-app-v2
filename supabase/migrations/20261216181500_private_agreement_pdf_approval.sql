begin;

-- One immutable decision per frozen version. Older agreements remain untouched.
create table public.introducer_agreement_pdf_approvals (
  agreement_id uuid primary key references public.introducer_agreement_review_copies(agreement_id),
  version integer not null,
  recipient text not null,
  terms_hash text not null,
  pdf_sha256 text not null,
  document_id text not null,
  source_revision text not null,
  approved_by uuid not null,
  approved_at timestamptz not null default clock_timestamp()
);
alter table public.introducer_agreement_pdf_approvals enable row level security;
revoke all on public.introducer_agreement_pdf_approvals from public,anon,authenticated,service_role;
grant select on public.introducer_agreement_pdf_approvals to service_role;

create function public.guard_introducer_pdf_approval() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'PDF approvals are immutable';
end $$;
revoke all on function public.guard_introducer_pdf_approval() from public,anon,authenticated,service_role;
create trigger immutable_pdf_approval before update or delete on public.introducer_agreement_pdf_approvals
for each row execute function public.guard_introducer_pdf_approval();

-- Follow the existing introducer lock order for freeze, approve and invitation creation.
create function public.lock_current_introducer_pdf(p_agreement uuid)
returns public.organisation_introducer_agreements language plpgsql set search_path='' as $$
declare a public.organisation_introducer_agreements; contact text;
begin
  select lower(btrim(i.contact_email)) into strict contact from public.organisation_introducers i
    join public.organisation_introducer_agreements g on g.introducer_id=i.id
    where g.id=p_agreement for update of i;
  select * into strict a from public.organisation_introducer_agreements where id=p_agreement for update;
  if a.status not in ('draft','sent') or contact is null or contact is distinct from a.terms_snapshot->>'contact_email'
    or exists(select from public.introducer_agreement_acceptances where agreement_id=a.id)
    or exists(select from public.organisation_introducer_agreements where introducer_id=a.introducer_id and version>a.version)
    then raise exception 'Agreement unavailable'; end if;
  return a;
end $$;
revoke all on function public.lock_current_introducer_pdf(uuid) from public,anon,authenticated,service_role;

create function public.freeze_introducer_review(p_agreement uuid,p_pdf jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare a public.organisation_introducer_agreements; bytes bytea;
begin
  a:=public.lock_current_introducer_pdf(p_agreement);
  bytes:=decode(p_pdf->>'pdf_base64','base64');
  if a.status<>'draft' or coalesce(p_pdf->>'source_revision','')='' or
    a.document_id is distinct from p_pdf->>'document_id' or a.terms_hash is distinct from p_pdf->>'terms_hash' or
    substring(bytes from 1 for 5)<>convert_to('%PDF-','UTF8') or
    encode(sha256(bytes),'hex') is distinct from p_pdf->>'pdf_sha256'
    then raise exception 'Invalid agreement snapshot'; end if;
  insert into public.introducer_agreement_review_copies(agreement_id,pdf_base64,pdf_sha256,source_revision)
    values(a.id,p_pdf->>'pdf_base64',p_pdf->>'pdf_sha256',p_pdf->>'source_revision')
    on conflict (agreement_id) do nothing;
end $$;

create function public.approve_introducer_review(p_agreement uuid,p_actor uuid,p_review jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare a public.organisation_introducer_agreements; r public.introducer_agreement_review_copies;
begin
  a:=public.lock_current_introducer_pdf(p_agreement);
  select * into strict r from public.introducer_agreement_review_copies where agreement_id=a.id;
  if p_review is distinct from jsonb_build_object('agreement_id',a.id,'version',a.version,
    'recipient',a.terms_snapshot->>'contact_email','terms_hash',a.terms_hash,'pdf_sha256',r.pdf_sha256,
    'document_id',a.document_id,'source_revision',r.source_revision)
    or encode(sha256(decode(r.pdf_base64,'base64')),'hex')<>r.pdf_sha256
    then raise exception 'Review mismatch'; end if;
  insert into public.introducer_agreement_pdf_approvals
    (agreement_id,version,recipient,terms_hash,pdf_sha256,document_id,source_revision,approved_by)
    values(a.id,a.version,a.terms_snapshot->>'contact_email',a.terms_hash,r.pdf_sha256,a.document_id,r.source_revision,p_actor);
end $$;

-- Replace the old combined freeze/invite path. Older callers cannot bypass approval.
create or replace function public.prepare_introducer_acceptance(p_agreement uuid,p_token_hash text,p_pdf jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare a public.organisation_introducer_agreements;
begin
  a:=public.lock_current_introducer_pdf(p_agreement);
  if not exists (
    select from public.introducer_agreement_pdf_approvals v
    join public.introducer_agreement_review_copies r using (agreement_id)
    join public.introducer_google_agreement_operations op using (agreement_id)
    where v.agreement_id=a.id and v.version=a.version and v.terms_hash=a.terms_hash
      and v.recipient=a.terms_snapshot->>'contact_email' and v.document_id=a.document_id
      and v.source_revision=r.source_revision and v.source_revision=p_pdf->>'source_revision'
      and v.pdf_sha256=r.pdf_sha256 and v.pdf_sha256=p_pdf->>'pdf_sha256'
      and encode(sha256(decode(r.pdf_base64,'base64')),'hex')=v.pdf_sha256
      and op.id=(p_pdf->>'operation_id')::uuid and op.lease_id=(p_pdf->>'lease_id')::uuid
      and op.introducer_id=a.introducer_id and op.action='send' and op.state='running'
      and op.lease_until>clock_timestamp() and op.progress->>'invitation_prepare_started'='true'
      and not (op.progress ? 'smtp_started')
  ) or exists(select from public.introducer_agreement_invitations where agreement_id=a.id and expires_at>now())
    then raise exception 'Active invitation or missing approval'; end if;
  insert into public.introducer_agreement_invitations(token_hash,agreement_id) values(p_token_hash,a.id);
end $$;

revoke all on function public.freeze_introducer_review(uuid,jsonb),public.approve_introducer_review(uuid,uuid,jsonb),
  public.prepare_introducer_acceptance(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.freeze_introducer_review(uuid,jsonb),public.approve_introducer_review(uuid,uuid,jsonb),
  public.prepare_introducer_acceptance(uuid,text,jsonb) to service_role;
commit;
