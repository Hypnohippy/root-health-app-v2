"use client";

import { useCallback, useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import IntroducerDemoAccess from './IntroducerDemoAccess';

const label=status=>({draft:'Draft',sent:'Sent',accepted:'Accepted',superseded:'Superseded'}[status] || 'Not generated');
const button={padding:'9px 13px',border:'1px solid #cbd5e1',borderRadius:6,background:'#fff',color:'#17212b',cursor:'pointer',fontSize:14};
const date=value=>value?new Date(value).toLocaleString('en-GB'):'Not recorded';
function ReviewFinalPdf({review,agreement,busy,onClose,onApprove}) {
  const dialog=useRef(null);
  const [checked,setChecked]=useState(false);
  const t=agreement.terms_snapshot;
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    element.querySelector('[data-review-body]').scrollTop=0;
    return ()=>element.close();
  },[]);
  return <dialog ref={dialog} onCancel={onClose} aria-labelledby="final-pdf-heading"
    style={{width:'min(940px,94vw)',maxWidth:'94vw',maxHeight:'94dvh',padding:0,border:0,borderRadius:20,
      color:'#20382d',background:'#faf9f3',boxShadow:'0 24px 80px #13291f40',overflow:'hidden',overflowWrap:'anywhere'}}>
    <div style={{display:'grid',gridTemplateRows:'auto minmax(0,1fr)',gridTemplateColumns:'minmax(0,1fr)',maxHeight:'94dvh'}}>
    <header style={{position:'static',background:'#20382d',color:'white',padding:'14px 18px',display:'flex',gap:12,alignItems:'center',justifyContent:'space-between',zIndex:1}}>
      <h2 id="final-pdf-heading" style={{fontSize:19,margin:0,color:'inherit'}}>Review final PDF</h2>
      <button style={{...button,borderRadius:24}} onClick={onClose}>Close</button>
    </header>
    <div data-review-body="true" style={{overflowY:'auto',overscrollBehavior:'contain',padding:'16px clamp(14px,3vw,28px)'}}>
      <strong>{t.introducer_name} &middot; Version {agreement.version}</strong>
      <p style={{margin:'6px 0'}}>{t.contact_name} &middot; {t.contact_email}</p>
      <p style={{margin:'6px 0'}}>{t.commission_percent}% {t.commission_structure==='recurring'?'recurring':'one-off'} commission on collected subscription revenue</p>
      <details><summary>Commercial details</summary>
        <p>Agreement period: {t.agreement_start || 'Not specified'} to {t.agreement_end || 'Open-ended'}</p>
        <p>Market: {t.market} &middot; Referral code: {t.referral_code || 'Not specified'}</p>
        <p>VAT registered: {t.vat_registered?'Yes':'No'} {t.vat_number}</p>
      </details>
      <p style={{whiteSpace:'pre-wrap',margin:'6px 0'}}>Special terms: {t.special_terms}</p>
      <p role="status">{agreement.approvedAt?'Approved '+date(agreement.approvedAt):'Awaiting approval'} &middot; <a href={review.url} target="_blank" rel="noopener noreferrer">Open full PDF in a new tab</a></p>
      <iframe title="Frozen agreement PDF" src={review.url} style={{display:'block',width:'100%',height:'52dvh',minHeight:280,border:0,borderRadius:12}}/>
      {!agreement.approvedAt && <>
        <label style={{display:'flex',gap:12,alignItems:'flex-start',padding:'18px 0',lineHeight:1.5}}>
          <input type="checkbox" style={{width:20,height:20,flexShrink:0}} checked={checked} onChange={e=>setChecked(e.target.checked)}/>
          I have reviewed this exact PDF, including the agreement wording, recipient and commercial terms. I approve it for delivery on behalf of Root.
        </label>
        <button disabled={busy || !checked} onClick={onApprove}
          style={{...button,background:'#20382d',color:'white',borderRadius:28,padding:'12px 20px',opacity:checked&&!busy?1:0.55}}>Approve PDF for Sending</button>
        <p style={{fontSize:14}}>Approval does not send an email. If the PDF is incomplete or unavailable, close without approving.</p>
      </>}
    </div>
    </div>
  </dialog>;
}

export default function IntroducerGoogleAgreement({introducer}) {
  const [data,setData]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [busy,setBusy]=useState(false),[special,setSpecial]=useState('None');
  const [failedRequest,setFailedRequest]=useState(null);
  async function api(method,body) {
    const {data:session}=await supabase.auth.getSession();
    if(!session?.session?.access_token) throw new Error('Please sign in again.');
    const response=await fetch(`/api/admin/introducers/google-agreements?introducerId=${encodeURIComponent(introducer.id)}`,{
      method,headers:{Authorization:`Bearer ${session.session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',
    });
    const result=await response.json();
    if(!response.ok) throw new Error(result.error || 'Agreement unavailable.');
    return result;
  }
  const load=useCallback(async()=>{
    try {const next=await api('GET');setData(next);setSpecial(next.agreements[0]?.terms_snapshot.special_terms || 'None');setError('');}
    catch(e){setError(e.message);}
  // Refresh after the existing commercial editor replaces its introducer data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[introducer]);
  useEffect(()=>{load();const refresh=()=>load();window.addEventListener('focus',refresh);return()=>window.removeEventListener('focus',refresh);},[load]);
  const latest=data?.agreements[0];
  const pending=data?.operations.find(op=>!op.deliveryUncertain);
  const uncertain=data?.operations.some(op=>op.deliveryUncertain && op.agreement_id===latest?.id);
  const mismatch=data?.needsUpdating || (latest && special!==latest.terms_snapshot.special_terms);
  async function run(action,retry=null) {
    let confirmed=false;
    if(!retry && action==='generate' && latest) {
      confirmed=window.confirm('Create a new agreement copy using the latest terms? Manual edits in the previous Google Doc will not be carried forward. Existing documents remain preserved.');
      if(!confirmed)return;
    }
    if(action==='send') {
      confirmed=window.confirm(`${retry?'Retry ':''}${latest?.status==='sent'||uncertain?'Resend':'Send'} this agreement to ${latest?.terms_snapshot.contact_email}? Confirm its content matches the frozen commercial terms below. The Google document stays private to Root. The recipient reviews a frozen PDF on Root. The original review PDF is reused after link expiry. An active invitation cannot be duplicated.`);
      if(!confirmed)return;
    }
    const body=retry || {action,introducerId:introducer.id,agreementId:latest?.id,requestId:crypto.randomUUID(),specialTerms:special,confirmed};
    setBusy(true);setError('');setMessage('');
    try {await api('POST',body);setFailedRequest(null);await load();setMessage(action==='fulfil'?'Fulfilment checked. Review archive and email status below.':action==='send'?'Email accepted by Resend.':'Agreement generated.');}
    catch(e){await load();setError(e.message);setFailedRequest(body);}
    finally {setBusy(false);}
  }
  async function copy() {try{await navigator.clipboard.writeText(latest.document_url);setMessage('Link copied.');}catch{setError('Clipboard unavailable. Open the agreement to copy its URL.');}}
  async function cancelPending() {
    if(!window.confirm('Cancel this unfinished operation? Any partial Google copy remains in Drive for manual reconciliation. No sent or accepted history will be deleted.'))return;
    setBusy(true);
    try{await api('POST',{action:'cancel',introducerId:introducer.id,requestId:pending.id,confirmed:true});setFailedRequest(null);await load();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const unavailable=busy || !data?.googleConfigured || Boolean(data?.configurationError);
  const [review,setReview]=useState(null);
  useEffect(()=>()=>{if(review)URL.revokeObjectURL(review.url);},[review]);
  useEffect(()=>{setReview(null);},[introducer.id,latest?.id]);
  async function reviewAction(action) {
    setBusy(true);setError('');setMessage('');
    try {
      const result=await api('POST',{action,introducerId:introducer.id,agreementId:latest.id,
        requestId:crypto.randomUUID(),...(action==='approve'?{confirmed:true,fingerprint:review.fingerprint}:{})});
      if(action==='review'){
        const bytes=Uint8Array.from(atob(result.pdf),c=>c.charCodeAt(0));
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
        if(hex!==result.sha256 || !result.fingerprint)throw Error('PDF verification failed. Please refresh.');
        setReview({id:latest.id,fingerprint:result.fingerprint,url:URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}))});
      }else{
        setReview(null);await load();setMessage('PDF approved. No invitation has been sent.');
      }
    }catch(e){setReview(null);setError(e.message);}
    finally{setBusy(false);}
  }
  const reviewable=latest && ['draft','sent'].includes(latest.status) && !latest.acceptance;
  const sendBlocked=!reviewable || !latest.approvedAt || mismatch || uncertain;
  const retryBody=pending?{requestId:pending.id,action:pending.action,introducerId:introducer.id,agreementId:pending.agreement_id,confirmed:true,specialTerms:special}:failedRequest;
  return <section aria-label={`Agreement for ${introducer.name}`} style={{borderTop:'1px solid #dce3e7',marginTop:18,paddingTop:16,minWidth:0}}>
    <h3 style={{fontSize:16,margin:'0 0 10px'}}>Agreement: {data?(latest?.acceptance?.archive_state==='pending'?'Accepted - PDF pending':label(latest?.status)):'Loading'}</h3>
    {latest?.acceptance && <><p>Customer accepted: {date(latest.acceptance.accepted_at)} by {latest.acceptance.evidence.full_name} ({latest.acceptance.evidence.email})</p>
      <p>Customer email: {latest.acceptance.deliveries.customer?.state || 'pending'} | Root email: {latest.acceptance.deliveries.root?.state || 'pending'}</p>
      {(latest.acceptance.deliveries.customer?.state==='unconfirmed' || latest.acceptance.deliveries.root?.state==='unconfirmed') &&
        <p>Unconfirmed email delivery requires checking Resend; retry does not resend a claimed email.</p>}</>}
    {error && <p role="alert" style={{color:'#a32335',overflowWrap:'anywhere'}}>{error}</p>}
    {message && <p role="status">{message}</p>}
    {data && !data.googleConfigured && <p>Google agreement connection not configured.</p>}
    {data?.configurationError && <p role="alert">{data.configurationError}</p>}
    {mismatch && <p role="status" style={{color:'#88530b',fontWeight:600}}>Agreement needs updating</p>}
    {latest?.status==='draft' && <p role="status">Private draft: the Google document stays private to Root. Send Agreement emails a secure Root link to review and accept a frozen PDF.</p>}
    {uncertain && <p role="alert">Email delivery is uncertain. Check provider records. Do not resend.</p>}
    {data && <>
      {reviewable && <div style={{padding:14,margin:'12px 0',borderRadius:16,background:'#edf3ea',color:'#20382d'}}>
        <strong>{mismatch?'Agreement needs updating':latest.approvedAt?'PDF approved '+date(latest.approvedAt):'PDF approval required'}</strong>
        <p style={{fontSize:14}}>The first review freezes this version. Check the private draft first. Changes after freezing require a revised agreement.</p>
        <button style={{...button,borderRadius:24}} disabled={unavailable || mismatch} onClick={()=>reviewAction('review')}>Review Final PDF</button>
      </div>}
      {reviewable && review?.id===latest.id && !mismatch && <ReviewFinalPdf review={review} agreement={latest}
        busy={busy} onClose={()=>setReview(null)} onApprove={()=>reviewAction('approve')}/>}
      <label style={{display:'block',fontSize:14}}>Special Terms
        <textarea aria-label={`Special Terms for ${introducer.name}`} value={special} onChange={e=>setSpecial(e.target.value)} maxLength={5000} rows={3}
          disabled={busy} style={{display:'block',boxSizing:'border-box',width:'100%',marginTop:6,padding:10,border:'1px solid #cbd5e1',borderRadius:6,font:'inherit',resize:'vertical'}} />
      </label>
      <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:12}}>
        {!latest && <button style={button} disabled={unavailable || !!pending} onClick={()=>run('generate')}>Generate Agreement</button>}
        {latest && <><a style={button} href={latest.document_url} target="_blank" rel="noopener noreferrer">{latest.status==='accepted'?'Open Accepted Agreement':'Open private Google Doc'}</a>
          <button style={button} onClick={copy}>Copy admin link</button></>}
        {latest?.status==='draft' && <button style={button} disabled={unavailable || !!pending || sendBlocked} onClick={()=>run('send')}>{uncertain?'Resend':'Send Agreement'}</button>}
        {latest?.status==='sent' && !latest.acceptance && <button style={button} disabled={unavailable || !!pending || sendBlocked} onClick={()=>run('send')}>Resend</button>}
        {latest?.acceptance && <button style={button} disabled={unavailable} onClick={()=>run('fulfil')}>Retry PDF / Notifications</button>}
        {latest?.pdf_document_url && <a style={button} href={latest.pdf_document_url} target="_blank" rel="noopener noreferrer">Open PDF</a>}
        {latest && (mismatch || latest.status==='accepted' || (reviewable && error.startsWith('Document changed'))) && <button style={button} disabled={unavailable || !!pending || latest.acceptance?.archive_state==='pending'} onClick={()=>run('generate')}>
          {latest.status==='accepted'?'Create Amendment':latest.status==='draft'?'Update Agreement':'Create Revised Agreement'}</button>}
        {retryBody && retryBody.action!=='accept' && !uncertain && <button style={button} disabled={unavailable || (retryBody.action==='send' && sendBlocked)} onClick={()=>run(retryBody.action,retryBody)}>Retry Pending Operation</button>}
        {pending?.canCancel && <button style={button} disabled={busy} onClick={cancelPending}>Cancel Pending Operation</button>}
        <button style={button} disabled={busy} onClick={load}>Refresh</button>
      </div>
      {latest && <details style={{marginTop:12}}><summary>Frozen commercial terms - version {latest.version}</summary>
        <dl style={{overflowWrap:'anywhere'}}>{Object.entries(latest.terms_snapshot).map(([key,value])=><div key={key} style={{marginTop:6}}>
          <dt style={{fontWeight:600}}>{key.replaceAll('_',' ')}</dt><dd style={{marginLeft:0}}>{String(value) || 'Not specified'}</dd></div>)}</dl></details>}
      {data.agreements.length>0 && <details style={{marginTop:12}}><summary>Agreement history ({data.agreements.length})</summary>
        <ul style={{paddingLeft:20}}>{data.agreements.map(a=><li key={a.id} style={{marginTop:10,overflowWrap:'anywhere'}}>
          <a href={a.document_url} target="_blank" rel="noopener noreferrer">Version {a.version}</a> - {a.acceptance?.archive_state==='pending'?'Accepted - PDF pending':label(a.status)}
          <div>Generated: {date(a.generated_at)}{a.sent_at?` | Sent: ${date(a.sent_at)}`:''}{a.acceptance?.accepted_at || a.accepted_at?` | Accepted: ${date(a.acceptance?.accepted_at || a.accepted_at)}`:''}</div>
          {a.pdf_document_url && <a href={a.pdf_document_url} target="_blank" rel="noopener noreferrer">Accepted PDF</a>}
        </li>)}</ul></details>}
    </>}
    <IntroducerDemoAccess introducer={introducer} />
  </section>;
}
