"use client";
import {useState} from "react";
import {supabase} from "../lib/supabase";
import {optionalMeasures,optionalScore} from "../lib/checkInPriorities";
import {checkInPage,coreHistory} from "../lib/checkInArchive";

export default function CheckInArchive({identity}){
  const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[retry,setRetry]=useState(null);
  async function open(page){
    setBusy(true);
    setRetry(null);
    try{setResult(await checkInPage(supabase,identity,page))}
    catch{setResult(null);setRetry(page)}
    finally{setBusy(false)}
  }
  return <details style={{padding:16}} onToggle={e=>{if(e.currentTarget.open&&!result&&!busy)open(0)}}>
    <summary>All Check-Ins and baselines</summary>
    {busy?<p role="status">Loading history…</p>:retry!==null?
      <p role="alert">History unavailable. <button onClick={()=>open(retry)}>Try again</button></p>:
      result&&<>
        <p aria-live="polite">Page {result.page+1} · Newest first</p>
        {result.page>0&&<button onClick={()=>open(result.page-1)}>Newer entries</button>}
        {result.more&&<button onClick={()=>open(result.page+1)}>Older entries</button>}
        {!result.rows.length&&<p>No entries on this page.</p>}
        {result.rows.map(row=><details key={row.id} style={{paddingBlock:8}}>
          <summary>{new Date(row.created_at).toLocaleString("en-GB")} · {row.assessment_type==="baseline"?"Baseline":"Check-In"}</summary>
          {coreHistory.map(k=><div key={k} style={{textTransform:"capitalize"}}>{k} · {row[k+"_score"]??"Not recorded"}</div>)}
          {optionalMeasures.filter(m=>Object.hasOwn(row.optional_scores||{},m.key)).map(m=>
            <div key={m.key}>{m.question} · {optionalScore(row,m.key)??"Not applicable"}</div>)}
        </details>)}
      </>}
  </details>;
}
