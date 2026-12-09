'use client';

import { useEffect,useRef,useState } from 'react';
import { ACCEPTANCE_TEXT,AUTHORITY_TEXT } from '../../../lib/introducerAgreementConsent.js';

export default function AcceptAgreement() {
  const token=useRef(''),started=useRef(false);
  const [review,setReview]=useState(null),[pdf,setPdf]=useState(''),[done,setDone]=useState(false),[completionMessage,setCompletionMessage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [fields,setFields]=useState({full_name:'',organisation:'',role:'',email:'',date:'',confirmed:false,authority:false});
  async function request(body) {
    const requestId=crypto.randomUUID();let response;
    try {
      response=await fetch('/api/introducer-agreement/accept',{method:'POST',headers:{'Content-Type':'application/json','X-Request-Id':requestId},
        body:JSON.stringify({...body,token:token.current}),cache:'no-store',referrerPolicy:'no-referrer'});
    } catch {
      throw Error(`Unable to reach Root Health. Please retry. If this continues, quote reference ${requestId}.`);
    }
    let result;
    try {result=await response.json();} catch {throw Error(`Agreement request failed. Quote reference ${response.headers.get('X-Request-Id') || requestId}.`);}
    if(!response.ok)throw Error(result.error || `Agreement request failed. Quote reference ${result.requestId || requestId}.`);return result;
  }
  useEffect(()=>{
    if(started.current)return;started.current=true;
    token.current=window.location.hash.slice(1);
    window.history.replaceState(window.history.state,'',window.location.pathname);
    if(!token.current){setError('Please open the private invitation from your agreement email.');return;}
    request({action:'review'}).then(result=>{
      setReview(result);setDone(result.accepted===true);
      if(result.accepted===true)setCompletionMessage('This agreement has already been recorded as accepted. Root Health is checking the remaining fulfilment steps.');
      setFields(f=>({...f,email:result.email,date:new Date().toLocaleDateString('en-CA')}));
      const bytes=Uint8Array.from(atob(result.pdf_base64),c=>c.charCodeAt(0));
      setPdf(URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})));
    }).catch(e=>setError(e.message));
  },[]);
  useEffect(()=>()=>{if(pdf)URL.revokeObjectURL(pdf);},[pdf]);
  async function accept(event) {
    event.preventDefault();setBusy(true);setError('');
    try {
      const result=await request({action:'accept',review_hash:review.review_hash,evidence:fields});
      if(result.accepted!==true || !result.accepted_at)throw Error(`Acceptance was not confirmed. Retry the same invitation or contact Root Health with reference ${result.requestId || 'unavailable'}.`);
      setCompletionMessage(result.pending
        ? 'Your acceptance is recorded. Agreement fulfilment is pending; Root Health will update you when it is complete.'
        : result.activationState==='activated'
          ? 'Your acceptance and agreement fulfilment are recorded. Your account is active.'
          : result.activationState==='activation_sent'
            ? 'Your acceptance and agreement fulfilment are recorded. The activation invitation has been issued to the verified email address.'
            : 'Your acceptance and agreement fulfilment are recorded. Account activation is pending; Root Health will update you.');
      setDone(true);
    }
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const input={display:'block',boxSizing:'border-box',width:'100%',padding:10,marginTop:5,border:'1px solid #b9c5cb',borderRadius:5,font:'inherit'};
  return <main style={{maxWidth:900,margin:'32px auto',padding:20,color:'#17212b',fontFamily:'Arial, sans-serif'}}>
    <h1 style={{fontSize:28}}>Root Health</h1><h2 style={{fontSize:22}}>Introducer Agreement</h2>
    {done?<p role="status">{completionMessage || 'Your Root Health Introducer Agreement has been recorded.'}</p>:<>
      {!review && !error && <p role="status">Loading your agreement...</p>}
      {review && <>
        <h3 style={{fontSize:18}}>Agreement and Commercial Terms — version {review.version}</h3>
        <a href={pdf} target="_blank" rel="noopener noreferrer">Open agreement PDF</a>
        {pdf && <iframe title="Agreement and Commercial Terms" src={pdf} style={{width:'100%',height:560,border:'1px solid #b9c5cb',marginTop:12}} />}
        <form onSubmit={accept} style={{display:'grid',gap:16,marginTop:24}}>
          {[['full_name','Full name','text',true],['organisation','Organisation (if applicable)','text',false],['role','Role / capacity','text',true],['email','Email','email',true],['date','Date','date',true]].map(([key,label,type,required])=>
            <label key={key}>{label}<input style={input} type={type} required={required} maxLength={key==='organisation'?300:200} readOnly={key==='email'} value={fields[key]} disabled={busy}
              onChange={e=>setFields({...fields,[key]:e.target.value})} /></label>)}
          <label><input type="checkbox" required checked={fields.confirmed} disabled={busy} onChange={e=>setFields({...fields,confirmed:e.target.checked})} /> {ACCEPTANCE_TEXT}</label>
          <label><input type="checkbox" required checked={fields.authority} disabled={busy} onChange={e=>setFields({...fields,authority:e.target.checked})} /> {AUTHORITY_TEXT}</label>
          <button type="submit" disabled={busy || !fields.confirmed || !fields.authority} style={{padding:12,borderRadius:5,font:'inherit'}}>{busy?'Recording acceptance...':'Accept Agreement'}</button>
        </form>
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
    <p>Questions? <a href="mailto:enquiries@roothealth.app">enquiries@roothealth.app</a></p>
  </main>;
}
