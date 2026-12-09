begin;

-- Keep the customer-consent function service-role-only, but require both
-- recorded confirmations regardless of whether the optional organisation
-- field was filled out. This function is the durable legal evidence gate.
create or replace function public.accept_introducer_agreement(p_token_hash text,p_evidence jsonb,p_review_hash text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.organisation_introducer_agreements; invitation public.introducer_agreement_invitations;
  review public.introducer_agreement_review_copies; acceptance public.introducer_agreement_acceptances;
begin
  select * into strict invitation from public.introducer_agreement_invitations where token_hash=p_token_hash and expires_at>now();
  select * into strict a from public.organisation_introducer_agreements where id=invitation.agreement_id;
  perform 1 from public.organisation_introducers where id=a.introducer_id for update;
  select * into strict a from public.organisation_introducer_agreements where id=a.id;
  select * into acceptance from public.introducer_agreement_acceptances where agreement_id=a.id;
  if found then return to_jsonb(acceptance); end if;
  if a.status<>'sent' or exists(select 1 from public.organisation_introducer_agreements where introducer_id=a.introducer_id and version>a.version)
    or exists(select 1 from public.introducer_google_agreement_operations where introducer_id=a.introducer_id and state not in ('completed','cancelled')
      and (action<>'send' or not (progress ? 'smtp_started') or lease_until>now())) then raise exception 'Agreement unavailable'; end if;
  select * into strict review from public.introducer_agreement_review_copies where agreement_id=a.id;
  if p_review_hash is distinct from review.pdf_sha256 or p_evidence->>'confirmed' is distinct from 'true'
    or p_evidence->>'acceptance_text' is distinct from 'I confirm that I have read and understood this Root Health Introducer Agreement and the Commercial Terms above and agree to be bound by them.'
    or p_evidence->>'authority' is distinct from 'true'
    or p_evidence->>'authority_text' is distinct from 'I confirm that I am authorised to enter into this Agreement on behalf of the organisation named above.'
    or nullif(trim(p_evidence->>'full_name'),'') is null or length(p_evidence->>'full_name')>200
    or nullif(trim(p_evidence->>'role'),'') is null or length(p_evidence->>'role')>200
    or length(coalesce(p_evidence->>'organisation',''))>300
    or lower(trim(p_evidence->>'email')) is distinct from lower(a.terms_snapshot->>'contact_email')
    or coalesce(p_evidence->>'date','') !~ '^\d{4}-\d{2}-\d{2}$'
    or to_char(to_date(p_evidence->>'date','YYYY-MM-DD'),'YYYY-MM-DD') is distinct from p_evidence->>'date' then
    raise exception 'Acceptance confirmation required';
  end if;
  insert into public.introducer_agreement_acceptances(agreement_id,evidence,terms_snapshot,terms_hash,review_pdf_sha256)
    values(a.id,p_evidence,a.terms_snapshot,a.terms_hash,review.pdf_sha256) returning * into acceptance;
  return to_jsonb(acceptance);
end $$;

commit;
