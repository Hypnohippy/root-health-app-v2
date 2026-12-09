import { introducerSignerMatchesTerms } from "../../../../lib/introducerSignerIdentity.js";
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { acceptanceOrigin,invitationReview,acceptanceEvidence,fulfilAcceptance } from '../../../../lib/introducerAgreementAcceptance.js';
import { createAgreementDrive,googleAgreementConfig } from '../../../../lib/googleAgreementDrive.js';
import { agreementAcceptanceNotifier } from '../../../../lib/introducerAgreementEmail.js';
import { sendIntroducerActivation } from '../../../../lib/introducerActivationHandoff.server.js';

export const runtime='nodejs';
export const maxDuration=120;
const reply=(body,status=200,requestId)=>Response.json(requestId?{...body,requestId}:body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...(requestId?{'X-Request-Id':requestId}:{})}});
const safeClass=error=>/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(error?.name || '')?error.name:'Error';
const durableAcceptance=(data,agreementId)=>Boolean(data && typeof data==='object' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.id || '') &&
  data.agreement_id===agreementId && Number.isFinite(Date.parse(data.accepted_at || '')) &&
  data.evidence?.confirmed===true && data.evidence?.authority===true);
export async function handleAcceptance(request,{env=process.env,createDatabase,reviewInvitation=invitationReview,buildEvidence=acceptanceEvidence,
  recordAcceptance,fulfil,activate=sendIntroducerActivation}={}) {
  const suppliedRequestId=request.headers.get('x-request-id') || '';
  const requestId=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(suppliedRequestId)?suppliedRequestId:randomUUID();
  let phase='request';let action='unknown';let recorded=null;
  try {
    if(request.headers.get('origin')!==acceptanceOrigin(env) || !request.headers.get('content-type')?.startsWith('application/json'))
      return reply({error:'Invalid agreement request.'},403,requestId);
    const raw=await request.text();if(raw.length>5000)return reply({error:'Request too large.'},413,requestId);
    const body=JSON.parse(raw);action=body.action;
    if(!['review','accept'].includes(action))return reply({error:'Invalid agreement action.'},400,requestId);
    phase='review';
    const db=createDatabase
      ? await createDatabase(env)
      : createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
    const {agreement,review,acceptance,tokenHash}=await reviewInvitation(db,body.token);
    if(action==='review')return reply({accepted:Boolean(acceptance),accepted_at:acceptance?.accepted_at || null,version:agreement.version,email:agreement.terms_snapshot.contact_email,
      pdf_base64:review.pdf_base64,review_hash:review.pdf_sha256},200,requestId);
    phase='evidence_validation';
    const evidence=buildEvidence(body.evidence || {},agreement.terms_snapshot.contact_email);
    // Verify signer identity BEFORE durable acceptance. A different named signer
    // must expressly attest organisation/role/authority for the frozen entity.
    if (!introducerSignerMatchesTerms(agreement.terms_snapshot, evidence)) {
      return reply({error:"The signer must be the named contact or an authorised representative of the organisation named in the agreement. Check the full name, organisation and authority confirmation before accepting."},409,requestId);
    }
    phase='acceptance_record';
    const acceptanceResult=recordAcceptance
      ? await recordAcceptance(db,{tokenHash,evidence,reviewHash:body.review_hash})
      : await db.rpc('accept_introducer_agreement',{p_token_hash:tokenHash,p_evidence:evidence,p_review_hash:body.review_hash});
    if(acceptanceResult?.error || !durableAcceptance(acceptanceResult?.data,agreement.id))throw Error('Acceptance was not durably confirmed.');
    recorded=acceptanceResult.data;
    let pending=true;
    phase='acceptance_fulfilment';
    try {
      const state=fulfil
        ? await fulfil({db,agreement})
        : await fulfilAcceptance({db,agreement,drive:createAgreementDrive(googleAgreementConfig()),
          notify:(...args)=>agreementAcceptanceNotifier()(...args)});
      pending=state?.pending!==false;
    } catch(error) { logFailure({requestId,action,phase,error}); }
    let activationPending=true;let activationState='pending';
    // Do not start onboarding until the existing fulfilment path confirms the
    // signed PDF is archived. The coordinator independently re-reads and
    // verifies the authoritative acceptance before provisioning anything.
    if(!pending) {
      phase='activation_handoff';
      try {
        const activation=await activate({db,introducerId:agreement.introducer_id,request,action:'automatic_acceptance'});
        activationState=activation.state || 'pending';
        activationPending=!['activation_sent','activated'].includes(activation.state);
      } catch(error) { logFailure({requestId,action,phase,error}); }
    }
    return reply({accepted:true,accepted_at:recorded.accepted_at,pending,activationPending,activationState},200,requestId);
  } catch(error) {
    logFailure({requestId,action,phase,error});
    if(recorded)return reply({accepted:true,accepted_at:recorded.accepted_at,pending:true,activationPending:true,activationState:'pending'},200,requestId);
    if(phase==='evidence_validation')return reply({error:`Check that every required field is complete and both confirmations are selected. Reference ${requestId}.`},400,requestId);
    if(action==='review')return reply({error:`We could not load or verify this agreement. Please contact enquiries@roothealth.app and quote reference ${requestId}.`},503,requestId);
    if(phase==='review')return reply({error:`We could not verify the current agreement state. Do not submit again yet; contact enquiries@roothealth.app and quote reference ${requestId}.`},503,requestId);
    return reply({error:`We could not confirm that your acceptance was recorded. Do not sign again yet. Contact enquiries@roothealth.app and quote reference ${requestId}. Retrying the same invitation is safe and will not create a second acceptance.` ,requestId},503,requestId);
  }
}

function logFailure({requestId,action,phase,error}) {
  // Log only a correlation ID and bounded classifications. Never log form data,
  // invitation tokens, terms, credentials, or provider/database error messages.
  console.error('introducer_agreement_acceptance_failure',{
    requestId,action:['review','accept'].includes(action)?action:'unknown',phase,
    errorClass:safeClass(error),errorCode:/^[A-Za-z0-9_-]{1,40}$/.test(error?.code || '')?error.code:null,
  });
}

export async function POST(request) { return handleAcceptance(request); }
