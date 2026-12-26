"use client";
import {useState,useEffect} from "react";
import {keys,measures} from "../lib/businessPeriods.js";
import {dateFields,unitFor} from "../lib/connect/sheets.js";
import {activationQuote} from "../lib/rootConnect.js";
import css from "./BusinessPerformance.module.css";

const dates={period_start:"Period start",period_end:"Period end",measured_on:"Measurement date"};
const letters="ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const fee=activationQuote("spreadsheet").pence/100;
const display=d=>d?new Date(d).toLocaleString("en-GB"):"Never";

export default function RootConnect({getAccessToken}){
  const [library,setLibrary]=useState(null), [org,setOrg]=useState("");
  const [busy,setBusy]=useState(false), [error,setError]=useState("");
  async function send(input){
    const token=await getAccessToken();
    if(!token)throw Error("Sign in as a Root administrator.");
    const response=await fetch("/api/admin/root-connect",{method:"POST",cache:"no-store",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(input)});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||"Unable to confirm this operation.");
    return result;
  }
  async function start(){
    setBusy(true);setError("");setOrg("");setLibrary(null);
    try{setLibrary(await send({op:"employers"}))}
    catch{setError("Could not verify Root administration. Sign in again or check the connection service.")}
    finally{setBusy(false)}
  }
  return <section className={css.panel}>
    <h3>Google Sheets</h3>
    {!library&&<button type="button" disabled={busy} onClick={start}>Manage employer connections</button>}
    {error&&<p role="alert">{error}</p>}
    {library&&<>
      {!library.email&&<p role="status">Google reader unavailable. Setup is required before importing.</p>}
      <label>Employer<select disabled={busy} value={org} onChange={e=>setOrg(e.target.value)}>
        <option value="">Select an employer</option>
        {library.employers.map(o=><option key={o.id} value={o.id}>{o.name} · {o.id.slice(-6)}</option>)}
      </select></label>
      {org&&<Employer key={org} {...{org,send,busy,setBusy}} email={library.email}/>}
    </>}
  </section>
}


function Employer({org,send,busy,setBusy,email}){
  const [list,setList]=useState(null),[cid,pick]=useState(null);
  const [config,configure]=useState({file:"",tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C"}});
  const [commercial,approve]=useState(false),[authorised,permit]=useState(false);
  const [zone,setZone]=useState("Europe/London"),[dailyConsent,consent]=useState(false);
  const [preview,show]=useState(null),[message,notify]=useState(""),[error,fail]=useState("");
  const current=list?.find(x=>x.id===cid);
  const source=current?.config||config;
  async function load(){
    const body=await send({op:"list",org});
    setList(body.connections);
  }
  useEffect(()=>{
    let live=true;
    send({op:"list",org}).then(r=>{if(live)setList(r.connections)})
      .catch(()=>{if(live)fail("Unable to load connections. Select the employer again.")});
    return ()=>{live=false};
  },[org]);
  function reset(next){
    pick(next);show(null);notify("");fail("");approve(false);permit(false);consent(false);
    setZone(list?.find(x=>x.id===next)?.daily_zone||"Europe/London");
  }
  async function act(op){
    if(busy)return;
    if(op==="disconnect"&&!window.confirm("Stop future reads? Imported figures and revisions will remain."))return;
    setBusy(true);fail("");notify("");
    try{
      const data=await send({org,cid,op,...source,commercial,authorised,zone,dailyConsent,
        ...(op==="apply"?{proof:preview.proof,expires:preview.expires}:{})});
      if(op==="preview"){show(data);return}
      reset(null);
      configure({file:"",tab:"Totals",columns:{period_start:"A",period_end:"B",measured_on:"C"}});
      notify(op==="schedule"?"Scheduled for 06:00 from tomorrow. Check the last successful sync to confirm delivery.":
        op==="pause"?"Daily updates paused. Imported history is retained.":
        op==="disconnect"?"Disconnected. Remove the reader’s Viewer access in Google Sheets too.":
        "Synchronised. "+data.summary.added+" new, "+data.summary.amended+" corrected, "+data.summary.unchanged+" unchanged.");
    }catch(e){show(null);fail(e.message)}
    finally{
      if(op!=="preview"||cid)try{await load()}catch{setList(null);fail("Refresh the employer to confirm the latest status.")}
      setBusy(false)
    }
  }
  return <>
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
    {list&&<fieldset disabled={busy}>
      <legend>Google Sheets connections</legend>
      {list.map(x=><div key={x.id} className={css.reading}>
        <strong>{x.config.tab} · {x.config.file.slice(-8)}</strong>
        <p>{x.disconnected_at?"Disconnected":x.last_error||"Connected"} · Last successful sync {display(x.last_success)} · Through {x.through_date||"—"}</p>
        {!x.disconnected_at&&<p>{x.next_run?"Daily at 06:00 · "+x.daily_zone+" · Next attempt (your time) "+display(x.next_run):"Manual updates only"}</p>}
        {!x.disconnected_at&&<button type="button" onClick={()=>reset(x.id)}>Manage {x.config.tab}</button>}
      </div>)}
      {current?<><button type="button" onClick={()=>reset(null)}>New connection</button>
        <button type="button" onClick={()=>act("disconnect")}>Disconnect</button></>:null}
      <h3>{current?"Review and synchronise":"Connect a totals sheet"}</h3>
      <p>Use a dedicated spreadsheet containing employer totals only. No names, medical details or individual records. Place this employer ID in A1, headings in row 2 and up to 1,000 reporting rows below.</p>
      <code>{org}</code>
      {email&&<p>Share the sheet as Viewer with {email}.</p>}
      <fieldset disabled={!!current} onChange={()=>show(null)}>
        <label>Spreadsheet link or ID<input value={source.file} onChange={e=>configure({...config,file:e.target.value})}/></label>
        <label>Tab name<input value={source.tab} onChange={e=>configure({...config,tab:e.target.value})}/></label>
        <p>Map the column letters. Use Sheets dates or YYYY-MM-DD. Enter percentages as points, e.g. 5 for 5%. Blanks skip a measure. Zero is recorded.</p>
        <div className={css.grid}>{[...dateFields,...keys].map(k=><label key={k}>
          {dates[k]||measures[k][0]+" ("+unitFor(k)+")"}
          <select value={source.columns[k]||""} onChange={e=>configure({...config,columns:{...config.columns,[k]:e.target.value}})}>
            <option value="">{dates[k]?"Choose":"Skip"}</option>
            {letters.map(l=><option key={l}>{l}</option>)}
          </select></label>)}</div>
      </fieldset>
      {!current&&<label><input style={{display:"inline",width:"auto",minHeight:0}} type="checkbox" checked={commercial}
        onChange={e=>{approve(e.target.checked);show(null)}}/> Commercial approval recorded for the £{fee} spreadsheet activation. This does not take payment.</label>}
      <p><label><input type="checkbox" style={{display:"inline",width:"auto",minHeight:0}} checked={authorised}
        onChange={e=>{permit(e.target.checked);show(null)}}/> The employer authorised this read-only totals sheet and mapping.</label></p>
      <button type="button" disabled={!email||!authorised||(!current&&!commercial)} onClick={()=>act("preview")}>Preview history</button>
      {current&&<details><summary>Daily updates</summary>
        {current.next_run?<button type="button" onClick={()=>act("pause")}>Pause daily updates</button>:<>
          <label>Employer time zone<select value={zone} onChange={e=>{setZone(e.target.value);consent(false)}}>
            {Intl.supportedValuesOf("timeZone").map(z=><option key={z}>{z}</option>)}
          </select></label>
          <label><input type="checkbox" style={{display:"inline",width:"auto",minHeight:0}} checked={dailyConsent}
            onChange={e=>consent(e.target.checked)}/> Employer has approved daily imports and historical corrections from this sheet. Missing periods will stop the import for review.</label>
          <button type="button" disabled={!email||!authorised||!dailyConsent} onClick={()=>act("schedule")}>Schedule daily at 06:00</button>
        </>}
      </details>}
      {preview&&<>
        <p>{preview.summary.added} new · {preview.summary.amended} {preview.summary.amended===1?"correction":"corrections"} · {preview.summary.unchanged} unchanged</p>
        <div className={css.scroll}><table><thead><tr>{["Measure","Start","End","Measured","Value","Unit"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{preview.rows.map((r,i)=><tr key={i}><td>{measures[r.measure][0]}</td><td>{r.period_start}</td><td>{r.period_end}</td>
            <td>{r.measured_on}</td><td>{r.amount}</td><td>{unitFor(r.measure)}</td></tr>)}</tbody></table></div>
        <button type="button" onClick={()=>act("apply")}>{current?"Confirm synchronisation":"Activate and import"}</button>
      </>}
    </fieldset>}
  </>
}
