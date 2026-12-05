Warning: truncated output (original token count: 13642)
Total output lines: 548

import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { agreementTerms,termsHash } from "../lib/introducerGoogleAgreementTerms.js";
import { PR70_CATALOG_REQUIREMENTS, PR70_MIGRATION_TARGETS, validatePr70MigrationTarget } from "../lib/pr70MigrationGate.server.js";
import { INTRODUCER_PREVIEW_PROJECT_ID, INTRODUCER_PREVIEW_SUPABASE_REF, ROOT_COMMERCIAL_SUPABASE_REF, ROOT_COMMERCIAL_VERCEL_PROJECT_ID, activationRequestOriginAllowed, commercialOnboardingBridgeReady, demoAccessSummary, introducerActivationOrigin, introducerCustomerOrigin, introducerInternalTargetOrigin, openActivationLink,parseExactHttpsOrigins,replacementDisposition,sealActivationLink,signOnboardingAssertion,signPreviewActivationReceipt,validateCommercialCallbackUrl,validatePreviewActivationLink,validatePreviewDeployment,verifiedAcceptedAgreement,verifyOnboardingAssertion,verifyPreviewActivationReceipt } from "../lib/professionalIntroducerOnboarding.server.js";

const secret="test-only-onboarding-secret-that-is-not-a-production-credential";
const introId="11111111-1111-4111-8111-111111111111";
const agreementId="22222222-2222-4222-8222-222222222222";
const acceptanceId="33333333-3333-4333-8333-333333333333";
const northstarOrganisationId="7e700070-0070-4070-8070-000000000070";
const commercial={id:introId,name:"Jane Introducer",contact_name:"Jane Introducer",contact_email:"jane@example.test",introducer_market:"corporate",introducer_type:"corporate_introducer",referral_code:"jane",vat_registered:false,vat_number:null,agreement_start_date:"2026-11-01",agreement_end_date:null,status:"active"};
const policy={commission_percent:20,commission_basis:"collected_subscription_revenue",commission_structure:"one_off",effective_from:"2020-01-01T00:00:00.000Z",effective_until:null};
const evidence=agreementTerms(commercial,[policy],"None");
const hash=termsHash(evidence);
function acceptedState(overrides={}) {
  const acceptance={id:acceptanceId,accepted_at:"2026-11-19T10:00:00.000Z",evidence:{full_name:"Jane Introducer",email:"jane@example.test"},terms_snapshot:evidence,terms_hash:hash,archive_state:"archived"};
  const agreement={id:agreementId,version:2,status:"accepted",accepted_at:acceptance.accepted_at,sent_to:"jane@example.test",terms_snapshot:evidence,accepted_terms_snapshot:evidence,terms_hash:hash,acceptance};
  return {introducer:commercial,policies:[policy],agreements:[agreement],...overrides};
}

async function previewMigrationFixture({organisationId=northstarOrganisationId,name="Northstar Studio (fictional)",status="demo",mappedOrganisationId=organisationId,mappedGrantCount=1}={}) {
  const preview=new PGlite();
  const userId="44444444-4444-4444-8444-444444444444";
  const alternateOrganisationId=organisationId==="7e700070-0070-4070-8070-000000000071" ? "7e700070-0070-4070-8070-000000000072" : "7e700070-0070-4070-8070-000000000071";
  await preview.exec(`create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role;
    create function public.professional_introducer_access_active() returns boolean language sql security invoker set search_path=pg_catalog as $$ select true $$;
    revoke all on function public.professional_introducer_access_active() from public,anon,authenticated,service_role;
    grant execute on function public.professional_introducer_access_active() to authenticated;
    create table public.organisations(id uuid primary key,name text not null,status text not null);
    create table public.professional_introducer_demo_access(id uuid primary key default gen_random_uuid(),user_id uuid not null,consultant_label text not null,granted_by uuid,created_at timestamptz not null default now(),expires_at timestamptz not null,revoked_at timestamptz,revoked_by uuid,demo_organisation_id uuid references public.organisations(id),check(expires_at>created_at and expires_at<=created_at+interval '30 days'));
    alter table public.professional_introducer_demo_access enable row level security;
    insert into public.organisations values('${organisationId}','${name.replaceAll("'","''")}','${status.replaceAll("'","''")}');
    insert into public.organisations values('${alternateOrganisationId}','Other fictional organisation','demo');
    grant select,insert,update on public.professional_introducer_demo_access to service_role;
    insert into public.professional_introducer_demo_access(user_id,consultant_label,expires_at,demo_organisation_id)
      select case when n=1 then '${userId}'::uuid else gen_random_uuid() end,'Existing test account','2026-12-01T00:00:00Z','${mappedOrganisationId}'
      from generate_series(1,${mappedGrantCount}) n;
    insert into auth.users(id) values('${userId}');`);
  return {preview,userId};
}

test("existing Root Demo Access status reflects only the latest verified agreement and lifecycle",()=>{
  const now=new Date("2026-11-21T12:00:00.000Z");
  const signed=demoAccessSummary(acceptedState(),null,now);
  assert.equal(signed.agreement.status,"signed_verified");
  assert.equal(signed.agreement.verified,true);
  assert.equal(signed.invitationStatus,"not_issued");
  assert.equal(signed.accountStatus,"awaiting_activation");
  const draft=acceptedState();draft.agreements[0].status="draft";
  assert.equal(demoAccessSummary(draft,null,now).agreement.status,"draft");
  const sent=acceptedState();sent.agreements[0].status="sent";
  assert.equal(demoAccessSummary(sent,null,now).agreement.status,"sent");
  const pendingArchive=acceptedState();pendingArchive.agreements[0].acceptance.archive_state="pending";
  assert.equal(demoAccessSummary(pendingArchive,null,now).agreement.status,"signed_archive_pending");
  const duplicateVersion=acceptedState();duplicateVersion.agreements.push({...duplicateVersion.agreements[0],id:randomUUID()});
  assert.equal(demoAccessSummary(duplicateVersion,null,now).agreement.status,"review_required");
  const futureInvite={state:"activation_sent",activation_expires_at:"2026-11-21T12:15:00.000Z"};
  assert.equal(demoAccessSummary(acceptedState(),futureInvite,now).invitationStatus,"sent");
  assert.equal(demoAccessSummary(acceptedState(),{...futureInvite,activation_expires_at:"2026-11-21T11:59:59.000Z"},now).invitationStatus,"expired");
  assert.equal(demoAccessSummary(acceptedState(),{state:"activated",preview_grant_expires_at:"2026-11-22T00:00:00.000Z"},now).accountStatus,"active");
  assert.equal(demoAccessSummary(acceptedState(),{state:"activated",preview_grant_expires_at:"2026-11-20T00:00:00.000Z"},now).accountStatus,"expired");
  assert.equal(demoAccessSummary(acceptedState(),{state:"activated"},now).accountStatus,"expired");
  assert.equal(demoAccessSummary(acceptedState(),{state:"revoked"},now).accountStatus,"revoked");
});

test("commercial Demo Access bridge fails closed outside the exact existing Root production deployment",()=>{
  const env={ROOT_INTRODUCER_ONBOARDING_ENABLED:"true",VERCEL_ENV:"production",VERCEL_PROJECT_ID:ROOT_COMMERCIAL_VERCEL_PROJECT_ID,
    VERCEL_GIT_COMMIT_REF:"main",ROOT_PRODUCTION_SUPABASE_PROJECT_REF:ROOT_COMMERCIAL_SUPABASE_REF,
    NEXT_PUBLIC_SUPABASE_URL:`https://${ROOT_COMMERCIAL_SUPABASE_REF}.supabase.co`,
    ROOT_INTRODUCER_ALLOWED_CALLBACK_ORIGINS:"https://www.roothealth.app,https://roothealth.app",
    ROOT_INTRODUCER_VERCEL_PROJECT_ID:INTRODUCER_PREVIEW_PROJECT_ID,
    ROOT_INTRODUCER_SUPABASE_PROJECT_REF:INTRODUCER_PREVIEW_SUPABASE_REF,
    ROOT_INTRODUCER_HANDOFF_MODE:"preview",
    ROOT_INTRODUCER_CUSTOMER_URL:"https://partners.roothealth.example",
    ROOT_INTRODUCER_CUSTOMER_ALLOWED_ORIGINS:"https://partners.roothealth.example",
    ROOT_AUTH_PREVIEW_URL:"https://root-health-introducer-demo-preview.vercel.app",
    ROOT_INTRODUCER_PREVIEW_ALLOWED_ORIGINS:"https://root-health-introducer-demo-preview.vercel.app"};
  assert.equal(commercialOnboardingBridgeReady(env),true);
  const previewOnly={...env};delete previewOnly.ROOT_INTRODUCER_CUSTOMER_URL;delete previewOnly.ROOT_INTRODUCER_CUSTOMER_ALLOWED_ORIGINS;
  assert.equal(commercialOnboardingBridgeReady(previewOnly),true,"internal Preview operation must not depend on customer-domain configuration");
  assert.equal(commercialOnboardingBridgeReady({...previewOnly,ROOT_INTRODUCER_HANDOFF_MODE:"customer"}),false);
  for(const mutate of [e=>delete e.ROOT_INTRODUCER_ONBOARDING_ENABLED,e=>e.ROOT_INTRODUCER_ONBOARDING_ENABLED="false",
    e=>e.VERCEL_ENV="preview",e=>e.VERCEL_PROJECT_ID="prj_5FntyaVgI1tQ7Q3IMKfkSTb2ETut",e=>e.VERCEL_GIT_COMMIT_REF="codex/professional-introducer-demo",
    e=>e.ROOT_PRODUCTION_SUPABASE_PROJECT_REF=INTRODUCER_PREVIEW_SUPABASE_REF,e=>e.NEXT_PUBLIC_SUPABASE_URL=`https://${INTRODUCER_PREVIEW_SUPABASE_REF}.supabase.co`,
    e=>e.ROOT_INTRODUCER_ALLOWED_CALLBACK_ORIGINS="https://root-health-introducer-demo-test.vercel.app",
    e=>{e.ROOT_INTRODUCER_HANDOFF_MODE="customer";e.ROOT_INTRODUCER_CUSTOMER_URL="https://roothealth.app";},
    e=>{e.ROOT_INTRODUCER_HANDOFF_MODE="customer";e.ROOT_INTRODUCER_CUSTOMER_ALLOWED_ORIGINS="https://elsewhere.example";}]){
    const bad={...env};mutate(bad);assert.equal(commercialOnboardingBridgeReady(bad),false);
  }
});

test("activation requires the current archived accepted agreement and exact recipient/terms evidence",()=>{
  const result=verifiedAcceptedAgreement(acceptedState(),introId);
  assert.equal(result.agreementId,agreementId);assert.equal(result.agreementVersion,2);assert.equal(result.recipientEmail,"jane@example.test");
  for(const mutate of [
    s=>{s.agreements[0].status="sent";},
    s=>{s.agreements[0].acceptance.archive_state="pending";},
    s=>{s.agreements[0].acceptance.evidence.email="other@example.test";},
    s=>{s.agreements[0].terms_hash="0".repeat(64);},
    s=>{s.agreements[0].accepted_terms_snapshot={...evidence,commission_percent:99};},
    s=>{s.introducer.status="inactive";},
    s=>{s.introducer.contact_email="other@example.test";},
    s=>{s.policies[0].commission_percent=25;},
    s=>{s.introducer.agreement_start_date="2026-12-01";},
    s=>{s.introducer.agreement_start_date="not-a-date";},
    s=>{s.introducer.agreement_end_date="2026-11-18";},
    s=>{s.introducer.agreement_end_date="2026-02-30";},
    s=>{s.agreements[0].superseded_at="2026-11-19T12:00:00.000Z";},
    s=>{s.agreements[0].cancelled_at="2026-11-19T12:00:00.000Z";},
    s=>{s.agreements[0].revoked_at="2026-11-19T12:00:00.000Z";},
    s=>{s.agreements.push({...s.agreements[0],id:randomUUID(),version:3,status:"sent"});},
  ]) { const state=acceptedState();mutate(state);assert.throws(()=>verifiedAcceptedAgreement(state,introId),/current, archived agreement acceptance/); }
  assert.throws(()=>verifiedAcceptedAgreement(acceptedState(),randomUUID()),/current, archived agreement acceptance/);
});

test("Preview activation receipt is deployment-bound, short-lived, one-use ready, and rejects forgery",()=>{
  const now=Date.now();
  const previewOrigin="https://root-health-introducer-demo-abcd.vercel.app";
  const aud="https://staging.roothealth.app/api/admin/introducers/onboarding";
  const payload={action:"activation_complete",iss:INTRODUCER_PREVIEW_PROJECT_ID,previewVercelProjectId:INTRODUCER_PREVIEW_PROJECT_ID,
    previewSupabaseProjectRef:INTRODUCER_PREVIEW_SUPABASE_REF,vercelEnvironment:"preview",gitBranch:"codex/professional-introducer-demo",
    previewDeploymentOrigin:previewOrigin,aud,jti:randomUUID(),introducerId:introId,agreementId,agreementVersion:2,acceptanceId,
    acceptedAt:"2026-11-19T10:00:00.000Z",acceptedTermsHash:hash,nonce:"a".repeat(64),requestId:randomUUID(),
    activationExpiresAt:new Date(now+60000).toISOString(),recipientEmail:"jane@example.test",contactName:"Jane Introducer",
    previewUserId:randomUUID(),previewOnboardingId:randomUUID(),ver…7642 tokens truncated…wait readFile(new URL("../supabase/migrations/20261121130000_pr70_preview_introducer_onboarding.sql",import.meta.url),"utf8"));
  assert.deepEqual((await preview.query("select o.id,o.name,o.status,count(g.id)::int as mappings from organisations o join professional_introducer_demo_access g on g.demo_organisation_id=o.id group by o.id,o.name,o.status")).rows,
    [{id:northstarOrganisationId,name:"Northstar Studio (fictional)",status:"demo",mappings:1}],
    "the existing fictional organisation and its one access mapping must be preserved");
  assert.equal((await preview.query("select count(*)::int n from professional_introducer_demo_access")).rows[0].n,1);
  assert.equal((await preview.query("select relrowsecurity from pg_class where oid='public.professional_introducer_onboarding'::regclass")).rows[0].relrowsecurity,true);
  assert.equal((await preview.query("select has_table_privilege('anon','public.professional_introducer_onboarding','select') allowed")).rows[0].allowed,false);
  assert.equal((await preview.query("select has_function_privilege('authenticated','public.activate_professional_introducer_onboarding(uuid,uuid,text)','execute') allowed")).rows[0].allowed,false);
  assert.equal((await preview.query("select has_function_privilege('service_role','public.activate_professional_introducer_onboarding(uuid,uuid,text)','execute') allowed")).rows[0].allowed,true);
  assert.equal((await preview.query("select has_function_privilege('authenticated','public.confirm_professional_introducer_onboarding(uuid,uuid,uuid)','execute') allowed")).rows[0].allowed,false);
  assert.equal((await preview.query("select has_function_privilege('authenticated','public.revoke_professional_introducer_onboarding(uuid,uuid)','execute') allowed")).rows[0].allowed,false);
  assert.equal((await preview.query("select has_function_privilege('authenticated','public.professional_introducer_access_active()','execute') allowed")).rows[0].allowed,true);
  assert.equal((await preview.query("select has_function_privilege('anon','public.professional_introducer_access_active()','execute') allowed")).rows[0].allowed,false);
  assert.equal((await preview.query("select has_function_privilege('service_role','public.professional_introducer_access_active()','execute') allowed")).rows[0].allowed,false);

  const onboardingId="55555555-5555-4555-8555-555555555555";
  const requestId="66666666-6666-4666-8666-666666666666";
  await preview.query(`insert into professional_introducer_onboarding(id,commercial_introducer_id,activation_request_id,assertion_jti,signed_assertion,contact_email,contact_name,agreement_id,agreement_version,accepted_terms_hash,acceptance_id,accepted_at,user_id,state,activation_expires_at)
    values($1,$2,$3,$3,$4,'jane@example.test','Jane Introducer',$5,2,$6,$7,now(),$8,'sent',now()+interval '15 minutes')`,[onboardingId,introId,requestId,"a".repeat(128),agreementId,hash,acceptanceId,userId]);
  const first=await preview.query("select activate_professional_introducer_onboarding($1,$2,$3) id",[onboardingId,userId,"Jane Introducer"]);
  const second=await preview.query("select activate_professional_introducer_onboarding($1,$2,$3) id",[onboardingId,userId,"Jane Introducer"]);
  assert.equal(first.rows[0].id,second.rows[0].id);
  assert.ok((await preview.query("select revoked_at from professional_introducer_demo_access where id=$1",[first.rows[0].id])).rows[0].revoked_at,
    "grant must remain unusable until Root confirms the signed receipt");
  assert.equal((await preview.query("select confirm_professional_introducer_onboarding($1,$2,$3) ok",[onboardingId,userId,first.rows[0].id])).rows[0].ok,true);
  assert.equal((await preview.query("select revoked_at from professional_introducer_demo_access where id=$1",[first.rows[0].id])).rows[0].revoked_at,null);
  assert.equal((await preview.query("select state from professional_introducer_onboarding where id=$1",[onboardingId])).rows[0].state,"activated");
  assert.equal((await preview.query("select revoke_professional_introducer_onboarding($1,$2) ok",[onboardingId,introId])).rows[0].ok,true);
  assert.ok((await preview.query("select revoked_at from professional_introducer_demo_access where id=$1",[first.rows[0].id])).rows[0].revoked_at);
  assert.equal((await preview.query("select state from professional_introducer_onboarding where id=$1",[onboardingId])).rows[0].state,"revoked");
  await assert.rejects(()=>preview.query("select confirm_professional_introducer_onboarding($1,$2,$3)",[onboardingId,userId,first.rows[0].id]));
  assert.equal((await preview.query("select count(*)::int n from professional_introducer_demo_access where user_id=$1",[userId])).rows[0].n,2);
  assert.equal((await preview.query("select count(*)::int n from professional_introducer_demo_access where demo_organisation_id=$1",[northstarOrganisationId])).rows[0].n,2);
});

test("Preview onboarding migration rejects any Northstar identity or access-mapping mismatch",async()=>{
  const migration=await readFile(new URL("../supabase/migrations/20261121130000_pr70_preview_introducer_onboarding.sql",import.meta.url),"utf8");
  for(const fixture of [
    {organisationId:"7e700070-0070-4070-8070-000000000071"},
    {name:"Northstar Studio"},
    {status:"active"},
    {mappedOrganisationId:"7e700070-0070-4070-8070-000000000071"},
    {mappedGrantCount:0},
    {mappedGrantCount:2},
  ]){
    const {preview}=await previewMigrationFixture(fixture);
    await assert.rejects(()=>preview.exec(migration),/verified fictional Northstar Studio demo fixture/,
      `must reject fixture ${JSON.stringify(fixture)}`);
  }
});

test("Root atomically consumes only a current archived agreement-bound Preview receipt",async()=>{
  const db=new PGlite();
  await db.exec(`create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role bypassrls;
    create table public.organisation_introducers(id uuid primary key,name text not null,notes text,status text not null,agreement_start_date date,agreement_end_date date);
    create table public.organisation_introducer_policies(id uuid primary key default gen_random_uuid(),introducer_id uuid not null);
    create table public.organisation_applications(id uuid primary key,introducer_id uuid);
    create table public.organisation_commissions(id uuid primary key,introducer_id uuid);
    create table public.organisation_commercial_documents(id uuid primary key,introducer_id uuid);
    create table public.personal_referral_attributions(id uuid primary key,introducer_id uuid);
    create table public.organisation_introducer_campaigns(id uuid primary key,introducer_id uuid);
    create table public.introducer_google_agreement_operations(id uuid primary key,introducer_id uuid);
    create table public.organisation_introducer_agreements(id uuid primary key,introducer_id uuid,version int,status text,superseded_at timestamptz,accepted_at timestamptz,accepted_by uuid,terms_hash text,terms_snapshot jsonb,accepted_terms_snapshot jsonb);
    create table public.introducer_agreement_acceptances(id uuid unique,agreement_id uuid,accepted_at timestamptz,archive_state text,terms_hash text,evidence jsonb);
    alter table public.organisation_introducer_agreements enable row level security;
    alter table public.introducer_agreement_acceptances enable row level security;
    grant select,update on public.organisation_introducers to service_role;
    grant select on public.organisation_introducer_agreements,public.introducer_agreement_acceptances to service_role;
    insert into public.organisation_introducers(id,name,notes,status,agreement_start_date,agreement_end_date) values('${introId}','Jane','', 'active',current_date-1,current_date+30);`);
  const sql=await readFile(new URL("../supabase/migrations/20261120130000_introducer_onboarding_admin.sql",import.meta.url),"utf8");
  await db.exec(sql);
  const onboardingId=randomUUID(),requestId=randomUUID(),previewUser=randomUUID(),previewGrant=randomUUID(),receiptJti=randomUUID();
  const acceptedAt=new Date().toISOString(), nonceHash="a".repeat(64), termsHashValue="b".repeat(64),receiptHash="c".repeat(64);
  const expiresAt=new Date(Date.now()+10*60*1000).toISOString(),grantExpiresAt=new Date(Date.now()+86400000).toISOString();
  const terms=JSON.stringify({contact_email:"jane@example.test",contact_name:"Jane Introducer"});
  await db.query(`insert into public.organisation_introducer_agreements
    (id,introducer_id,version,status,accepted_at,accepted_by,terms_hash,terms_snapshot,accepted_terms_snapshot)
    values($1,$2,2,'accepted',$3,$4,$5,$6::jsonb,$6::jsonb)`,[agreementId,introId,acceptedAt,acceptanceId,termsHashValue,terms]);
  await db.query(`insert into public.introducer_agreement_acceptances(id,agreement_id,accepted_at,archive_state,terms_hash,evidence)
    values($1,$2,$3,'archived',$4,$5::jsonb)`,[acceptanceId,agreementId,acceptedAt,termsHashValue,JSON.stringify({email:"jane@example.test",full_name:"Jane Introducer"})]);
  await db.query(`insert into public.organisation_introducer_onboarding
    (id,introducer_id,state,agreement_id,agreement_version,acceptance_id,recipient_email,accepted_terms_hash,accepted_at,activation_request_id,activation_nonce_hash,activation_expires_at)
    values($1,$2,'activation_sent',$3,2,$4,'jane@example.test',$5,$6,$7,$8,$9)`,[onboardingId,introId,agreementId,acceptanceId,termsHashValue,acceptedAt,requestId,nonceHash,expiresAt]);
  await db.exec("set role service_role");
  const args=[receiptJti,onboardingId,introId,requestId,nonceHash,agreementId,2,acceptanceId,acceptedAt,termsHashValue,"jane@example.test",previewUser,previewGrant,grantExpiresAt,receiptHash];
  assert.equal((await db.query(`select public.complete_professional_introducer_onboarding(${args.map((_,i)=>`$${i+1}`).join(",")}) ok`,args)).rows[0].ok,true);
  const row=(await db.query("select state,preview_user_id,preview_grant_id from public.organisation_introducer_onboarding where id=$1",[onboardingId])).rows[0];
  assert.deepEqual(row,{state:"activated",preview_user_id:previewUser,preview_grant_id:previewGrant});
  await assert.rejects(()=>db.query(`select public.complete_professional_introducer_onboarding(${args.map((_,i)=>`$${i+1}`).join(",")})`,args),/duplicate key|unique/i);
  const retry=[randomUUID(),...args.slice(1)];
  assert.equal((await db.query(`select public.complete_professional_introducer_onboarding(${retry.map((_,i)=>`$${i+1}`).join(",")}) ok`,retry)).rows[0].ok,true);
  const mismatch=[randomUUID(),...args.slice(1)];mismatch[11]=randomUUID();
  await assert.rejects(()=>db.query(`select public.complete_professional_introducer_onboarding(${mismatch.map((_,i)=>`$${i+1}`).join(",")})`,mismatch),/conflicts with completed access/i);
  await db.exec("reset role");
});

test("new onboarding SQL is additive and never applies or copies customer rows",async()=>{
  const fs=await import("node:fs/promises");
  const root=await fs.readFile(new URL("../supabase/migrations/20261120130000_introducer_onboarding_admin.sql",import.meta.url),"utf8");
  const demo=await fs.readFile(new URL("../supabase/migrations/20261121130000_pr70_preview_introducer_onboarding.sql",import.meta.url),"utf8");
  assert.doesNotMatch(root,/\b(drop\s+table|truncate\s)\b/i);
  assert.match(root,/delete from public\.organisation_introducer_policies where introducer_id=p_introducer_id/);
  assert.match(root,/delete from public\.organisation_introducers where id=p_introducer_id/);
  assert.match(root,/organisation_commissions where introducer_id=p_introducer_id/);
  assert.doesNotMatch(demo,/\b(drop\s+table|truncate\s|delete\s+from)\b/i);
  assert.match(root,/organisation_introducer_agreements/);assert.match(root,/introducer_agreement_acceptances/);
  assert.match(demo,/professional_introducer_demo_access/);assert.doesNotMatch(demo,/witkwlgldxjwwxmpcyva|SUPABASE_SERVICE_ROLE_KEY|service_role_key/);
});

