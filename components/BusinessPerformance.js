"use client";
import {useEffect,useState} from "react";
import {supabase} from "../lib/supabase";
import {fictional,readPeriods,savePeriods} from "../lib/businessSource";
import {keys,measures,windowFor,preceding,shift,today,performance,around,validDate,recordRows,validateBatch,importHistory} from "../lib/businessPeriods";
import {readSpreadsheet} from "../lib/readSpreadsheet";
import css from "./BusinessPerformance.module.css";

const periods={week:"Weekly",month:"Monthly",quarter:"Quarterly",year:"Calendar year",financial:"Financial year",custom:"Custom"};
const label=k=>measures[k]?.[0]||"Turnover";
const fmt=(n,k)=>n==null?"—":(k==="agency_spend"?"£":"")+Number(n).toLocaleString("en-GB",{maximumFractionDigits:2})+(k==="turnover"?"%":"");
const dates=([a,b])=>a+" – "+b;
function DateField({label,value,change}){
  return <label>{label}<input type="date" value={value||""} onChange={e=>change(e.target.value)}/></label>
}
function Frequency({value,change,compare}){
  return <label>{compare?"Compare":"Frequency"}<select value={value} onChange={e=>change(e.target.value)}>
    {Object.entries(periods).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    {compare&&<option value="rolling">Rolling 12 months</option>}
  </select></label>
}
function Entry({data,save,busy,report,org,historyUpload}){
  const [freq,setFreq]=useState("month"), [range,setRange]=useState([]), [values,setValues]=useState({});
  const [measured,setMeasured]=useState(""),[batch,setBatch]=useState([]),[original,setOriginal]=useState(null);
  const [reason,setReason]=useState("");
  const [adoption,setAdoption]=useState(data.adoption||""),[financial,setFinancial]=useState(data.financial||4);
  const [cost,setCost]=useState({effective_on:today()});
  const pref="root.business.frequency."+org;
  function suggest(kind,latest=data.rows) {
    const f=data.financial||4;
    const end=latest.filter(r=>!r.replaced_at).map(r=>r.period_end).sort().at(-1);
    const next=end?shift(end,1):null;
    const last=preceding(windowFor(kind,today(),f),kind,f);
    const proposed=kind==="custom"?[next||last[0],""]:next?windowFor(kind,next,f):last;
    setFreq(kind);setRange(proposed);setMeasured(proposed[1]);
  }
  useEffect(()=>{let kind;try{kind=localStorage.getItem(pref)}catch{}suggest(Object.hasOwn(periods,kind)?kind:"month")},[org]);
  function clear(rows){
    setValues({});setOriginal(null);setReason("");setBatch([]);suggest(freq,rows);
  }
  function changeStart(date){
    const next=freq==="custom"||!validDate(date)?[date,range[1]]:windowFor(freq,date,data.financial||4);
    setRange(next);setMeasured(next[1]);
  }
  async function store(){
    try{
      const rows=batch.length?batch:recordRows(values,range[0],range[1],measured);
      if(original){
        if(!reason.trim())throw Error("Give a reason for this correction.");
        Object.assign(rows[0],{supersedes:original.id,reason:reason.trim()});
      }
      validateBatch(data.rows,rows);
      const saved=await save(rows);
      if(saved){try{if(!original)localStorage.setItem(pref,freq)}catch{}clear(saved.rows)}
    }catch(e){report(e.message)}
  }
  useEffect(()=>{
    if(!historyUpload || historyUpload.org!==org)return;
    const section=document.getElementById("business-entry");
    section.open=true;
    section.querySelector("details")?.setAttribute("open","");
    section.scrollIntoView({block:"start"});
    if(original||Object.values(values).some(Boolean)){
      report("Finish your current entry before choosing a historical file.");
      return;
    }
    void upload(historyUpload.file);
  },[historyUpload]);
  async function upload(file){
    if(!file)return;
    setBatch([]);
    try{
      const XLSX=await import("xlsx");
      const workbook=readSpreadsheet(XLSX,file.name,await file.arrayBuffer(),{cellDates:true,raw:true});
      const rows=importHistory(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{raw:true}));
      validateBatch(data.rows,rows);setBatch(rows);report("");
    }catch(e){report("Import paused. "+e.message)}
  }
  return <>
    <details style={{scrollMarginTop:120}} id="business-entry" open={original?true:undefined}>
      <summary>{original?"Correct "+label(original.measure):"Record measurements"}</summary>
      <fieldset disabled={busy}>
      {!batch.length&&<>
        <p>Enter any figures you have, including before Root. Leave unchanged measures blank. Enter 0 for a measured zero.</p>
        <div className={css.grid}>
          <Frequency value={freq} change={v=>suggest(v)}/>
          <DateField label="Period start" value={range[0]} change={changeStart}/>
          <DateField label="Period end / vacancy snapshot" value={range[1]} change={v=>{setRange([range[0],v]);setMeasured(v);setFreq("custom")}}/>
          <DateField label="Measured on" value={measured} change={setMeasured}/>
        </div>
        <div className={css.grid}>{(original?[original.measure]:keys).map(k=><label key={k}>{label(k)} ({measures[k][1]})
          <input inputMode="decimal" value={values[k]??""} onChange={e=>setValues({...values,[k]:e.target.value})}/></label>)}</div>
        {original&&<label>Reason for correction<input maxLength={240} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
        <p>Average workforce means the average number employed over this period. Supply staff departures as a count. Root calculates turnover.</p>
      </>}
      {!original&&!Object.values(values).some(Boolean)&&<details><summary>Import historical periods from Excel or CSV</summary>
        <p>One period per row on the first sheet. Use YYYY-MM-DD or Excel dates. Only completed measures are imported.</p>
        <a download="Root-business-history.csv" href="data:text/csv;charset=utf-8,Period%20start,Period%20end,Measurement%20date,Sickness%20days,Staff%20departures,Agency%20spend,Overtime%20hours,Vacancies,Average%20workforce%0A">Download column template</a>
        <input aria-label="Historical spreadsheet" type="file" accept=".xlsx,.xls,.csv" onChange={e=>{upload(e.target.files[0]);e.target.value=""}}/>
        {!!batch.length&&<History rows={batch}/>}
      </details>}
      <button type="button" onClick={store}>{batch.length?"Import "+batch.length+" measurements":original?"Save correction":"Save measurements"}</button>
      {(original||batch.length>0)&&<button type="button" onClick={()=>clear(data.rows)}>Cancel</button>}
      </fieldset>
    </details>
    <details><summary>Measurement history and corrections</summary><History rows={data.rows} correct={r=>{
      setOriginal(r);setBatch([]);setValues({[r.measure]:String(r.amount)});setReason("");setRange([r.period_start,r.period_end]);setMeasured(r.measured_on);setFreq("custom");
      document.getElementById("business-entry")?.scrollIntoView();
    }}/></details>
    <details><summary>Root adoption, financial year and cost assumptions</summary>
      <fieldset disabled={busy}><div className={css.grid}>
      <DateField label="Root adoption date" value={adoption} change={setAdoption}/>
      <label>Financial year starts in<select value={financial} onChange={e=>setFinancial(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Date(2024,i,1).toLocaleString("en-GB",{month:"long"})}</option>)}</select></label></div>
      <button type="button" onClick={()=>save([],{adoption:adoption||null,financial_month:financial})}>Save calendar</button>
      <p>Record the full set of employer costs in pounds from the effective date. Blank costs are unknown from that date.</p>
      <div className={css.grid}><DateField label="Effective from" value={cost.effective_on} change={v=>setCost({...cost,effective_on:v})}/>
      {Object.entries({sickness:"Per sickness day",departure:"Per departure",overtime:"Per overtime hour"}).map(([k,l])=><label key={k}>{l}<input type="number" min="0" step="0.01" value={cost[k]??""} onChange={e=>setCost({...cost,[k]:e.target.value||null})}/></label>)}</div>
      <button type="button" onClick={()=>save([],cost)}>Save dated costs</button>
      {data.costs.map(c=><p key={c.id}>{c.effective_on} · Day {fmt(c.sickness,"agency_spend")} · Departure {fmt(c.departure,"agency_spend")} · Hour {fmt(c.overtime,"agency_spend")}</p>)}
      </fieldset>
    </details>
  </>
}
function History({rows,correct}){
  return <div className={css.scroll}><table><thead><tr>{["Measure","Period","Measured","Value","Source","Revision"].map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={r.id||i}><td>{label(r.measure)}</td><td>{dates([r.period_start,r.period_end])}</td><td>{r.measured_on}</td><td>{fmt(r.amount,r.measure)}</td><td>{r.source} {r.reason}</td><td>{r.replaced_at?"Superseded":correct&&<button type="button" onClick={()=>correct(r)}>Correct</button>}</td></tr>)}</tbody></table></div>
}
function Trend({data,markers}){
  const [key,set]=useState("sickness_days");
  const rows=data.rows.filter(r=>!r.replaced_at&&r.measure===key).sort((a,b)=>a.period_end.localeCompare(b.period_end));
  const max=Math.max(1,...rows.map(r=>r.amount));
  return <details><summary>Historical trend and milestones</summary>
    <label>Measure<select value={key} onChange={e=>set(e.target.value)}>{keys.map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
    <p>Each bar is one recorded period. Compare like durations. Missing periods have no bar.</p>
    <div className={css.scroll}>{[...rows.map(r=>({...r,date:r.period_end})),...markers].sort((a,b)=>a.date.localeCompare(b.date)).map((r,i)=>r.title?
      <strong key={i} className={css.marker}>{r.date} · {r.title}</strong>:
      <div className={css.bar} key={i}><span>{dates([r.period_start,r.period_end])}</span><span style={{width:r.amount/max*100+"%",background:"#537368",height:10,borderRadius:12}}/><b>{fmt(r.amount,key)}</b></div>)}</div>
  </details>
}
function Cell({item,k}){
  return <td>{fmt(item.value,k)}<small>{item.date?(item.complete?"As of ":"Earlier snapshot ")+item.date:
    item.complete?"Complete":item.covered?item.covered+" days · partial":item.split?"Crosses boundary":"Missing"}</small></td>
}
function Comparison({data,onRange}){
  const [kind,setKind]=useState("month"),[anchor,setAnchor]=useState(fictional?data.rows[0]?.period_end||today():shift(windowFor("month",today())[0],-1));
  const [custom,setCustom]=useState(()=>around(anchor,30).flat()),[marker,setMarker]=useState(""),[span,setSpan]=useState("3m");
  const markers=[...(data.adoption?[{title:"Root adoption",date:data.adoption}]:[]),...data.events.flatMap(e=>[
    {title:"Planned · "+e.title,date:e.planned},{title:e.status+" · "+e.title,date:e.date},{title:"Review · "+e.title,date:e.review}
  ].filter(m=>m.date))];
  const events=markers.filter(m=>!m.title.startsWith("Planned ·")&&!m.title.startsWith("Review ·"));
  const end=validDate(anchor)?windowFor(kind,anchor,data.financial||4):null;
  const pair=validDate(marker)?around(marker,span):kind==="custom"?[custom.slice(0,2),custom.slice(2)]:end?[preceding(end,kind,data.financial||4),end]:null;
  const valid=pair&&pair.flat().every(validDate)&&pair.every(([a,b])=>a<=b)&&pair[0][1]<pair[1][0];
  const signature=valid?pair.flat().join(","):"";
  useEffect(()=>{onRange?.(signature?signature.split(","):null)},[signature,onRange]);
  const result=valid?performance(data,...pair):null;
  const [cost,setCost]=useState("sickness_days");
  const estimate=result?.estimates[cost];
  return <>
    {onRange&&<p>Ask Root uses the selected dates for your next question or new Voice session.</p>}
    <div className={css.grid}>
      <label>Comparison basis<select value={marker} onChange={e=>setMarker(e.target.value)}><option value="">Reporting periods</option>{events.map((m,i)=><option key={i} value={m.date}>{m.title} · {m.date}</option>)}</select></label>
      {marker?<label>Each side of milestone<select value={span} onChange={e=>setSpan(e.target.value.endsWith("m")?e.target.value:+e.target.value)}>{[1,3,6,12].map(n=><option value={n+"m"} key={n}>{n} full {n===1?"month":"months"}</option>)}{[7,28,30,90,180,365].map(n=><option value={n} key={n}>{n} days</option>)}</select></label>:
      <><Frequency value={kind} change={setKind} compare/>{kind==="custom"?["Earlier start","Earlier end","Later start","Later end"].map((l,i)=><DateField key={l} label={l} value={custom[i]} change={v=>setCustom(custom.map((x,j)=>i===j?v:x))}/>):<DateField label={kind==="rolling"?"Ending on":"Period containing"} value={anchor} change={setAnchor}/>}</>}
    </div>
    {!result?<p>Choose two ordered, non-overlapping periods.</p>:<>
      <p>{marker&&typeof span==="string"?"Whole months only. A partial milestone month is omitted. ":""}{dates(pair[0])} ({result.before.length} days) compared with {dates(pair[1])} ({result.after.length} days).</p>
      <div className={css.scroll} tabIndex={0} aria-label="Scrollable business comparison"><table><thead><tr><th>Measure</th><th>Latest recorded · all dates</th><th>Earlier</th><th>Later</th><th>Observed change</th><th>Per 100 staff / 30 days</th></tr></thead>
      <tbody>{[...keys,"turnover"].map(k=>{
        const latest=result.latest[k],change=result.changes[k],a=result.before.items[k],b=result.after.items[k];
        return <tr key={k}><th>{label(k)}</th><td>{fmt(latest?.value,k)}<small>{latest&&"To "+latest.end+" · recorded "+latest.date}</small></td>
          <Cell k={k} item={a}/><Cell k={k} item={b}/>
          <td>{change?fmt(change.difference,k==="turnover"?"":k)+(k==="turnover"?" pp":""):"—"}<small>{change?.percent!=null?fmt(change.percent,"turnover"):""}</small></td>
          <td>{a.per100Per30Days!=null||b.per100Per30Days!=null?fmt(a.per100Per30Days,k)+" → "+fmt(b.per100Per30Days,k):"—"}</td></tr>
      })}</tbody></table></div>
      <p>— means unavailable. The latest value retains its original date. Recorded totals exclude periods crossing a boundary. Partial coverage is never extrapolated. Vacancies show the last snapshot. Turnover uses departures divided by the time-weighted average workforce. For unequal periods compare the adjusted figures.</p>
      <details><summary>Estimated financial impact</summary>
      <label>Choose one cost driver<select value={cost} onChange={e=>setCost(e.target.value)}>{["sickness_days","departures","overtime_hours"].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
      <p>{estimate?fmt(estimate.gbp,"agency_spend")+" estimated reduction (negative means increased cost), using "+fmt(estimate.price,"agency_spend")+" per unit from "+estimate.effective+" for both periods.":"Requires complete periods of equal days or whole months and an employer cost effective by the later start date."}</p>
      <p>Agency expenditure is recorded separately. Drivers may overlap. Do not add these estimates together.</p></details>
    </>}
    <Trend data={data} markers={markers}/>
    <p>These are observed changes. Other factors may have contributed.</p>
  </>
}
export default function BusinessPerformance({org,edit=false,onRange,historyUpload,refresh}){
  const [data,setData]=useState(null),[message,report]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{
    let current=true;
    if(org)readPeriods(supabase,org).then(d=>{if(current){setData(d);report("")}}).catch(e=>{if(current){setData(null);report(e.message)}});
    return ()=>{current=false};
  },[org,refresh]);
  async function save(rows,settings){
    if(busy)return;
    setBusy(true);report("");
    let committed=false;
    try{
      await savePeriods(supabase,org,rows,settings);committed=true;
      const next=await readPeriods(supabase,org);setData(next);report("Saved. Business history updated.");return next;
    }catch(e){report(committed?"Saved. Refresh to load the updated history.":e.message)}
    finally{setBusy(false)}
  }
  if(!org)return null;
  return <section className={css.panel}>
    <details open={edit||undefined}><summary>{fictional?"Fictional business performance":"Business performance"}</summary>
    {fictional&&<p>Illustrative employer data only. This example reloads unchanged.</p>}
    {data&&edit&&!fictional&&<Entry {...{data,save,busy,report,org,historyUpload}}/>}
    <p role="status">{busy?"Saving…":message||(!data?"Loading business history…":"")}</p>
    {data&&<>
      <Comparison data={data} onRange={onRange}/>
      {Object.keys(data.legacy||{}).length>0&&<details><summary>Earlier review figures without reporting periods</summary>
        <p>Latest review entries only. Excluded from period totals. Historical turnover units are unconfirmed.</p>
        {Object.entries(data.legacy).map(([k,r])=><p key={k}>{label(k)} · {fmt(r.value,k==="turnover"?"":k)} · {r.date}</p>)}
      </details>}
    </>}
    </details>
  </section>
}
