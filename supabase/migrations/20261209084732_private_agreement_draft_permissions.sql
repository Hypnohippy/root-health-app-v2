begin;

-- A generated agreement is a private draft. Preserve the previous agreement's
-- state until this version is explicitly sent and SMTP confirms acceptance.
create or replace function public.finish_introducer_google_operation(p_id uuid,p_lease uuid,p_result jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare op public.introducer_google_agreement_operations; a public.organisation_introducer_agreements;
begin
  select * into strict op from public.introducer_google_agreement_operations where id=p_id;
  perform 1 from public.organisation_introducers where id=op.introducer_id for update;
  select * into strict op from public.introducer_google_agreement_operations where id=p_id for update;
  if op.state='completed' then return op.agreement_id; end if;
  if op.state='cancelled' then raise exception 'Operation was cancelled'; end if;
  if op.lease_id is distinct from p_lease then raise exception 'Operation lease lost'; end if;
  if op.action='generate' then
    if p_result->>'document_id' is null or (op.progress->>'merged')::boolean is distinct from true then raise exception 'Document not complete'; end if;
    insert into public.organisation_introducer_agreements(id,introducer_id,previous_agreement_id,version,status,document_id,document_url,
      template_document_id,template_revision,terms_snapshot,terms_hash,created_by)
    values(op.agreement_id,op.introducer_id,(op.payload->>'previous_id')::uuid,(op.payload->>'version')::integer,'draft',
      p_result->>'document_id',p_result->>'document_url',op.payload->>'template_id',p_result->>'template_revision',op.payload->'terms',op.payload->>'terms_hash',op.actor_id);
  elsif op.action='send' then
    if p_result->>'message_id' is null then raise exception 'Delivery receipt required'; end if;
    update public.organisation_introducer_agreements set status='sent',sent_at=coalesce(sent_at,now()),
      sent_to=coalesce(sent_to,p_result->>'recipient'),email_message_id=coalesce(email_message_id,p_result->>'message_id'),
      sent_terms_snapshot=coalesce(sent_terms_snapshot,terms_snapshot) where id=op.agreement_id and status in ('draft','sent')
      returning * into a;
    if not found then raise exception 'Agreement cannot be sent'; end if;
    -- Supersede the prior version only after the explicit send has a confirmed
    -- delivery receipt. Until then its complete historical row remains unchanged.
    update public.organisation_introducer_agreements set status='superseded',superseded_at=now()
      where id=a.previous_agreement_id and status in ('draft','sent');
  else
    update public.organisation_introducer_agreements set status='accepted',accepted_at=now(),accepted_by=op.actor_id,
      accepted_terms_snapshot=terms_snapshot,pdf_document_id=p_result->>'pdf_document_id',pdf_document_url=p_result->>'pdf_document_url',
      pdf_sha256=p_result->>'pdf_sha256',source_revision=p_result->>'source_revision' where id=op.agreement_id and status='sent';
    if not found then raise exception 'Agreement cannot be accepted'; end if;
  end if;
  update public.introducer_google_agreement_operations set state='completed',result=p_result,completed_at=now(),lease_until=null where id=p_id;
  return op.agreement_id;
end $$;

revoke all on function public.finish_introducer_google_operation(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.finish_introducer_google_operation(uuid,uuid,jsonb) to service_role;

commit;
