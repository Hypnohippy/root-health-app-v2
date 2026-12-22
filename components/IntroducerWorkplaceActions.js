"use client";
import WorkplaceAnswer from './WorkplaceAnswer';
import {draftLabels,draftTitles} from '../lib/workplaceQuestions';
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
const styles={
  panel:{marginTop:20,padding:22,border:"1px solid #c8d6c6",borderRadius:18,background:"rgba(255,255,255,.92)",color:"#24372c"},
  controls:{display:"flex",gap:9,flexWrap:"wrap",margin:"15px 0"},
  button:{font:"inherit",border:"1px solid #9db59f",background:"#ecf2e9",color:"#27442f",padding:"11px 16px",borderRadius:30,cursor:"pointer"},
  field:{display:"grid",gap:6,margin:"12px 0",fontWeight:600},
  input:{font:"inherit",padding:11,border:"1px solid #b5c3b4",borderRadius:10,width:"100%",boxSizing:"border-box",color:"#202820",background:"white"},
  note:{fontSize:14,lineHeight:1.55,color:"#4b5a4c"},preview:{whiteSpace:"pre-wrap",overflowWrap:"anywhere",lineHeight:1.6,padding:16,background:"#f3f5ef",borderRadius:12},
};
const statuses=[["","All"],["planned","Planned"],["in_progress","In Progress"],["in_review","In Review"],["completed","Completed"]];
function defaultAction(answer,question){
  return {title:"Review Root's workplace recommendation",type:"action_plan",rationale:answer.slice(0,1600),
    evidence_summary:"Review the protected fictional employer evidence PDF before claiming a finding.",
    expected_outcome:"A considered HR decision and an agreed next step.",success_measure:"Review progress in the next anonymous workforce assessment.",
    owner:"HR / People Team",review_date:"",source_question:question.slice(0,1000)};
}
export default function IntroducerWorkplaceActions({answer,question,kind,responseId,onRefine}){
  const [mode,setMode]=useState("list");
  const [draft,setDraft]=useState(()=>defaultAction(answer||"",question||""));
  const [documentTitle,setDocumentTitle]=useState("Root Workplace evidence and next steps");
  const [documentBody,setDocumentBody]=useState(answer||"");
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [actions,setActions]=useState([]);
  const [filter,setFilter]=useState("");
  const [expanded,setExpanded]=useState(null);
  const [saved,setSaved]=useState(false);
  const [lastSavedTitle,setLastSavedTitle]=useState("");
  useEffect(()=>{
    setDocumentTitle(draftTitles[kind]||'Root Workplace evidence and next steps');
    setDraft(defaultAction(answer||"",question||""));setDocumentBody(answer||"");setSaved(false);setMode(answer?"":"list");setConfirmed(false);
  },[answer,question,responseId,kind]);
  async function authorisedCall(method,body){
    const session=(await supabase.auth.getSession()).data.session;
    if(!session?.access_token)throw new Error("Please sign in again.");
    return fetch("/api/introducer/workplace-actions",{method,headers:{
      Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})
    },cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
  }
  async function fetchActions() {
    const response=await authorisedCall("GET");
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Unable to load fictional actions.");
    if(!Array.isArray(data.actions))throw new Error("The action register returned an invalid response.");
    setActions(data.actions);
    return data.actions;
  }
  async function loadActions() {
    setBusy(true);setNotice("");
    try{
      await fetchActions();
      setMode("list");
    }catch(e){setNotice(e.message||"Unable to load actions.");}
    finally{setBusy(false);}
  }
  useEffect(()=>{
    let active=true;
    async function initialLoad(){
      try {
        const response=await authorisedCall("GET");
        const data=await response.json().catch(()=>({}));
        if(active && response.ok && Array.isArray(data.actions))setActions(data.actions);
      } catch {
        // The signed-in register can always be retried from its visible button.
      }
    }
    initialLoad();
    return ()=>{active=false;};
  },[]);
  async function perform(operation){
    if(busy||!confirmed)return;
    setBusy(true);setNotice("");
    try{
      const body=operation==="save"?{operation,confirmed:true,action:draft}
        :operation==="pdf"?{operation,confirmed:true}
        :{operation,confirmed:true,title:documentTitle,content:documentBody};
      const response=await authorisedCall("POST",body);
      if(!response.ok){const payload=await response.json().catch(()=>({}));throw new Error(payload.error||"The request failed.");}
      if(operation==="save"){
        const created=await response.json().catch(()=>({}));
        if(!created?.saved || !created?.action?.id)throw new Error("The save was not confirmed by the server.");
        // The screen reports success only after rereading the server's register.
        // Never mistake a PDF export or a POST response for saved persistence.
        const items=await fetchActions();
        if(!items.some(item=>item.id===created.action.id))
          throw new Error("The server accepted the save, but the action was not found on reload. Please contact Root before retrying.");
        setSaved(true);setLastSavedTitle(created.action.title);
        setMode("list");
        setFilter("");
        setExpanded(created.action.id);
        setNotice("Saved and verified in the fictional action register: "+created.action.title);
      }else{
        const blob=await response.blob();
        const href=URL.createObjectURL(blob);
        const link=document.createElement("a");link.href=href;link.download=operation==="pdf"?"root-protected-fictional-evidence.pdf":"root-fictional-document-draft.pdf";
        document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),10000);
        setNotice("Fictional PDF prepared for download.");
      }
    }catch(e){setNotice(e.message||"Operation unavailable.");}
    finally{setBusy(false);setConfirmed(false);}
  }
  const input=(key,label,type="text")=><label key={key} style={styles.field}>{label}
    {key==="rationale"||key==="evidence_summary"||key==="expected_outcome"||key==="success_measure"
      ?<textarea rows={3} style={styles.input} maxLength={4000} value={draft[key]} onChange={e=>setDraft(p=>({...p,[key]:e.target.value}))}/>
      :<input style={styles.input} type={type} required={key==="title"} maxLength={key==="title"||key==="owner"?200:undefined}
        value={draft[key]} onChange={e=>setDraft(p=>({...p,[key]:e.target.value}))}/>}
  </label>;
  const active=actions.filter(a=>!filter||a.status===filter);
  return <section style={styles.panel} aria-label="Root workplace output actions">
    <h3>Continue with this response</h3>
    <p style={styles.note}>These actions demonstrate the same next steps as Workplace, using fictional records only. Review before saving or exporting; AI prose is not proof of cause or outcome.</p>
    <div style={styles.controls}>
      <button style={styles.button} type="button" onClick={()=>{setMode("action");setConfirmed(false);setNotice("");}} disabled={!answer||saved}>{saved?"Action saved":kind==="action"?"Accept and save as Action / Initiative":"Save as Action / Initiative"}</button>
      <button style={styles.button} type="button" onClick={()=>{setMode("pdf");setConfirmed(false);setNotice("");}}>Protected evidence PDF</button>
      <button style={{...styles.button,...(kind&&kind!=="action"?{order:-1,background:"#243d2b",color:"white"}:{})}} type="button" onClick={()=>{setMode("draft");setConfirmed(false);setNotice("");}}>{draftLabels[kind]||"Create Document Draft"}</button>
      {answer&&responseId&&<button style={styles.button} type="button" onClick={onRefine}>Refine response</button>}
      <button style={styles.button} type="button" onClick={loadActions} disabled={busy}>Current Actions &amp; Initiatives ({actions.length})</button>
    </div>
    {mode==="action"&&<div>
      <h4>Review before saving the fictional action</h4>
      <p style={styles.note}>AI wording is a draft. The evidence field is NOT prefilled with unverified AI claims. Review the protected PDF separately.</p>
      {input("title","Action title")}
      <label style={styles.field}>Action type
        <select style={styles.input} value={draft.type} onChange={e=>setDraft(p=>({...p,type:e.target.value}))}>
          <option value="action_plan">Action plan</option><option value="intervention">Intervention</option><option value="decision">Decision</option>
        </select>
      </label>
      {input("rationale","Rationale (AI-proposed; review before saving)")}
      {input("evidence_summary","Evidence summary (enter only reviewed evidence)")}
      {input("expected_outcome","Expected outcome")}
      {input("success_measure","Success measure")}
      {input("owner","Proposed owner")}
      {input("review_date","Review date","date")}
    </div>}
    {mode==="pdf"&&<div><h4>Protected fictional employer evidence</h4>
      <p style={styles.note}>The server will regenerate the current privacy-protected aggregate evidence, including suppression, rather than export the AI answer as verified evidence. Data and metrics may have changed since the question was asked.</p>
    </div>}
    {mode==="draft"&&<div><h4>Prepare a fictional document draft</h4>
      <p style={styles.note}>Editable narrative is not validated evidence. The exported PDF labels it as unverified, and adds a separately generated protected aggregate appendix. Check names and unsupported claims before sharing.</p>
      <label style={styles.field}>Document title<input style={styles.input} value={documentTitle} maxLength={160} onChange={e=>{setDocumentTitle(e.target.value);setConfirmed(false);}}/></label>
      <label style={styles.field}>Editable draft<textarea style={styles.input} rows={10} value={documentBody} maxLength={8000} onChange={e=>{setDocumentBody(e.target.value);setConfirmed(false);}}/></label>
      <details><summary>Preview document wording</summary><WorkplaceAnswer content={documentBody}/></details>
    </div>}
    {["action","pdf","draft"].includes(mode)&&<>
      <label style={styles.field}><span><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I have reviewed the fictional output and its evidence limitations.</span></label>
      <div style={styles.controls}>
        <button type="button" style={styles.button} disabled={!confirmed||busy||(mode==="action"&&!draft.title.trim())||(mode==="draft"&&(!documentTitle.trim()||!documentBody.trim()))}
          onClick={()=>perform(mode==="action"?"save":mode==="pdf"?"pdf":"draft_pdf")}>{busy?"Working…":mode==="action"?"Save reviewed fictional action":"Download fictional PDF"}</button>
        <button type="button" style={styles.button} disabled={busy} onClick={()=>{setMode("");setConfirmed(false);}}>Cancel</button>
      </div>
    </>}
    {mode==="list"&&<div>
      <h4>Current Actions &amp; Initiatives (fictional)</h4>
      <p style={styles.note}>Saved plans are not executed actions. Latest 50 records for this signed-in introducer only.</p>
      <div style={styles.controls}>{statuses.map(([value,label])=><button type="button" key={value} aria-pressed={filter===value} style={{...styles.button,...(filter===value?{background:"#284a33",color:"white"}:{})}} onClick={()=>setFilter(value)}>{label} ({actions.filter(a=>!value||a.status===value).length})</button>)}</div>
      {active.length?active.map(action=><div key={action.id} style={{...styles.panel,marginTop:10,padding:14}}>
        <button type="button" style={styles.button} onClick={()=>setExpanded(expanded===action.id?null:action.id)} aria-expanded={expanded===action.id}>{action.title} — {action.status.replaceAll("_"," ")}</button>
        {expanded===action.id&&<div><p><strong>Owner:</strong> {action.owner||"Not assigned"}</p><p><strong>Review:</strong> {action.review_date||"Not set"}</p>
          <p><strong>Rationale:</strong> {action.rationale||"Not recorded"}</p><p><strong>Reviewed evidence:</strong> {action.evidence_summary||"Not recorded"}</p>
          <p><strong>Expected outcome:</strong> {action.expected_outcome||"Not recorded"}</p><p><strong>Success measure:</strong> {action.success_measure||"Not recorded"}</p>
        </div>}
      </div>):<p>No fictional actions in this view.</p>}
    </div>}
    {notice&&<p role="status" style={{...styles.note,padding:"12px 14px",borderRadius:12,background:saved?"#e2efe2":"#fff2e8",fontWeight:700}}>{notice}</p>}
    {lastSavedTitle&&<p style={styles.note}>Last verified saved action: <strong>{lastSavedTitle}</strong></p>}
  </section>;
}
