"use client";
import {useEffect,useState,useCallback} from "react";
import {supabase} from "../lib/supabase";
import {fictional,readPeriods,savePeriods} from "../lib/businessSource";
import {keys,measures,windowFor,preceding,shift,today,performance,around,validDate,recordRows,validateBatch} from "../lib/businessPeriods";
import {mapFile,columns,suggestMapping} from "../lib/learningColumns";
import {readSpreadsheet} from "../lib/readSpreadsheet";
import css from "./BusinessPerformance.module.css";

const periods={week:"Weekly",month:"Monthly",quarter:"Quarterly",year:"Calendar year",financial:"Financial year",custom:"Custom"};
const label=k=>measures[k]?.[0]||"Turnover";
const fmt=(n,k)=>n==null?"—":(k==="agency_spend"?"£":"")+Number(n).toLocaleString("en-GB",{maximumFractionDigits:2})+(k==="turnover"||k==="reported_turnover"?"%":"");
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
export function useLearningPeriods(org,values){
  const [data,setData]=useState(null),[busy,setBusy]=useState(false),[message,report]=useState("");
  const [imported,markImported]=useState([]);
  const [revision,reload]=useState(0);
  const [file,setFile]=useState(null),[mapping,map]=useState([]),[choices,choose]=useState({});
  const [batch,stage]=useState(null);
  const [freq,setFreq]=useState("month"),[range,setRange]=useState([]),[measured,setMeasured]=useState("");
  const pref="root.business.frequency."+org;
  function suggest(kind,source=data){
    const f=source?.financial||4;
    const end=source?.rows.filter(r=>!r.replaced_at).map(r=>r.period_end).sort().at(-1);
    const next=end?shift(end,1):null;
    const last=preceding(windowFor(kind,today(),f),kind,f);
    const pair=kind==="custom"?[next||last[0],""]:next?windowFor(kind,next,f):last;
    setFreq(kind);setRange(pair);setMeasured(pair[1]);
  }
  function discard(){setFile(null);stage(null);choose({});report("")}
  useEffect(()=>{
    let active=true;setData(null);markImported([]);discard();
    if(org)readPeriods(supabase,org).then(d=>{
      if(!active)return;
      setData({...d,org});
      let f;try{f=localStorage.getItem(pref)}catch{}
      suggest(Object.hasOwn(periods,f)?f:"month",d);
    }).catch(e=>{if(active)report(e.message)});
    return ()=>{active=false}
  },[org,revision]);
  async function upload(source){
    if(!source)return;
    discard();setBusy(true);
    try{
      const XLSX=await import("xlsx");
      const book=readSpreadsheet(XLSX,source.name,await source.arrayBuffer(),{cellDates:true,raw:true});
      const [headers,...lines]=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,blankrows:false,defval:null});
      if(!headers?.length||!lines.length||lines.length>3000)throw Error();
      const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(headers)));
      const id=pref+".columns."+Array.from(new Uint8Array(digest)).join(".");
      let stored;try{stored=JSON.parse(localStorage.getItem(id))}catch{}
      map(Array.isArray(stored)&&stored.length===headers.length?stored:suggestMapping(headers));
      setFile({headers,lines,id,org});
    }catch{report("Use an Excel or CSV file with headings and up to 3,000 rows on the first sheet.")}
    finally{setBusy(false)}
  }
  function preview(){
    try{
      const next=mapFile(file.lines,mapping,range,choices);
      if(next.rows.length)validateBatch(data.rows,next.rows);
      stage(next);report("");
    }catch(e){stage(null);report(e.message)}
  }
  function prepare(){
    if(!data||org!==data.org||busy)throw Error("Wait for the organisation history to load.");
    if(file&&(!batch||batch.unknown.length||!batch.confirmed||file.org!==org))throw Error("Review and confirm the spreadsheet or remove it.");
    const manual=Object.values(values).some(v=>String(v??"").trim())?recordRows({...values,reported_turnover:values.turnover},...range,measured):[];
    for(const r of manual)if(imported.includes(r.measure==="reported_turnover"?"turnover":r.measure))r.source="spreadsheet";
    const rows=[...manual,...(batch?.rows||[])];
    if(rows.length)validateBatch(data.rows,rows);
    return rows;
  }
  async function save(rows,settings){
    if(busy||data?.org!==org)return;
    setBusy(true);report("");
    try{
      await savePeriods(supabase,org,rows,settings);
      if(settings?.review){
        try{localStorage.setItem(pref,freq);if(file)localStorage.setItem(file.id,JSON.stringify(mapping))}catch{}
        markImported([]);discard();
      }
      try{
        const d=await readPeriods(supabase,org);setData({...d,org});
        if(settings?.review)suggest(freq,d);
        report("Saved. Business history updated.");return d;
      }catch{setData(null);report("Saved. Refresh to see the updated history.");return true}
    }catch(e){report(e.message);if(settings?.review)throw e}
    finally{setBusy(false)}
  }
  const context=batch?.context||[];
  const latest=k=>data?.rows.filter(r=>!r.replaced_at&&r.measure===k).sort((a,b)=>b.period_end.localeCompare(a.period_end))[0];
  const period=<div className={[css.panel,css.period].join(" ")}>
    <div className={css.grid}>
      <Frequency value={freq} change={v=>{stage(null);suggest(v)}}/>
      <DateField label="Period start" value={range[0]} change={v=>{stage(null);const pair=freq==="custom"||!validDate(v)?[v,range[1]]:windowFor(freq,v,data?.financial||4);setRange(pair);setMeasured(pair[1])}}/>
      <DateField label="Period end" value={range[1]} change={v=>{stage(null);setRange([range[0],v]);setMeasured(v);setFreq("custom")}}/>
      <DateField label="Measured on" value={measured} change={setMeasured}/>
    </div>
    <p>Leave unchanged figures blank. Enter 0 for a measured zero. Use average workforce and departures to calculate turnover. A supplied percentage applies only to its exact period. Vacancies are counted at period end.</p>
    {file&&<button type="button" onClick={discard}>Remove spreadsheet</button>}
    <p role="status">{busy?"Working…":message}</p></div>;
  const importer=file&&<div className={css.panel}>
    <strong>Map a spreadsheet or import history</strong>
    <p>Use organisation totals only. First sheet, one row per period. Use Excel dates or YYYY-MM-DD. Omitted dates use the reporting period below. Column choices are remembered on this browser after saving.</p>
    {file&&<>
      <div className={css.grid}>{file.headers.map((h,i)=><label key={i}>{String(h||"Column "+(i+1))}
        <select value={mapping[i]} onChange={e=>{map(mapping.map((v,j)=>i===j?e.target.value:v));stage(null);choose({})}}>
        <option value="">Ignore</option>{Object.entries(columns).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>)}</div>
      <button type="button" onClick={preview}>Preview import</button>
      <button type="button" onClick={discard}>Remove file</button>
      {batch?.unknown.map(([key,options])=><label key={key}>{key}<select value={choices[key]||""} onChange={e=>choose({...choices,[key]:e.target.value})}><option value="">Choose category and preview again</option><option value="skip">Ignore</option>{options.map(x=><option key={x}>{x}</option>)}</select></label>)}
      {batch&&!batch.unknown.length&&<>
        {!!batch.rows.length&&<History rows={batch.rows}/>}
        {context.map((c,i)=><p key={i}>{c.date} · {c.kind} · {c.title}</p>)}
        <button type="button" onClick={()=>stage({...batch,confirmed:!batch.confirmed})}>{batch.confirmed?"Confirmed · undo":"Include in this review"}</button>
      </>}
    </>}
    <p role="status">{message}</p></div>;
  function completed(){
    try{localStorage.setItem(pref,freq);if(file)localStorage.setItem(file.id,JSON.stringify(mapping))}catch{}
    reload(v=>v+1);
  }
  return {period,upload,discard,markImported,markManual:k=>markImported(old=>old.filter(x=>x!==k)),completed,importer,latest,prepare,save,context,file,busy,timeline:data?.org===org&&<HistorySettings key={org} {...{data,busy,save,report,message}}/>};
}
function HistorySettings({data,busy,save,report,message}){
  const [original,select]=useState(null),[amount,change]=useState(""),[reason,explain]=useState("");
  const [adoption,setAdoption]=useState(data.adoption||""),[financial,setFinancial]=useState(data.financial||4);
  const [cost,setCost]=useState({effective_on:today()});
  async function saveSection(event, rows, settings){
    const section=event.currentTarget.closest("details");
    if(!await save(rows,settings))return false;
    section.open=false;
    section.querySelector("summary").focus({preventScroll:true});
    return true;
  }
  async function correct(event){
    try{
      if(!reason.trim())throw Error("Give a reason for this correction.");
      const [row]=recordRows({[original.measure]:amount},original.period_start,original.period_end,today());
      if(await saveSection(event,[{...row,supersedes:original.id,reason:reason.trim()}]))select(null);
    }catch(e){report(e.message)}
  }
  return <div className={[css.panel,css.timeline].join(" ")}>
    <a href="/business-performance">Business Performance &amp; Impact →</a>
    <details><summary>Measurement history and corrections</summary>
    {original&&<><label>{label(original.measure)} · {original.period_end}<input value={amount} onChange={e=>change(e.target.value)}/></label>
    <label>Reason for correction<input maxLength={240} value={reason} onChange={e=>explain(e.target.value)}/></label>
    <button type="button" disabled={busy} onClick={correct}>Save correction</button><button type="button" onClick={()=>select(null)}>Cancel</button></>}
    <History rows={data.rows} correct={r=>{select(r);change(String(r.amount));explain("");document.getElementById("measure-history")?.scrollIntoView()}}/>
    </details>
    {(data.context||[]).map((x,i)=><p key={i}>{x.date} · {x.kind} · {x.title}</p>)}
    <p role="status">{message}</p>
    <details><summary>Root adoption, financial year and cost assumptions</summary>
      <fieldset disabled={busy}><div className={css.grid}>
      <DateField label="Root adoption date" value={adoption} change={setAdoption}/>
      <label>Financial year starts in<select value={financial} onChange={e=>setFinancial(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Date(2024,i,1).toLocaleString("en-GB",{month:"long"})}</option>)}</select></label></div>
      <button type="button" onClick={event=>saveSection(event,[],{adoption:adoption||null,financial_month:financial})}>Save calendar</button>
      <p>Record the full set of employer costs in pounds from the effective date. Blank costs are unknown from that date.</p>
      <div className={css.grid}><DateField label="Effective from" value={cost.effective_on} change={v=>setCost({...cost,effective_on:v})}/>
      {Object.entries({sickness:"Per sickness day",departure:"Per departure",overtime:"Per overtime hour"}).map(([k,l])=><label key={k}>{l}<input type="number" min="0" step="0.01" value={cost[k]??""} onChange={e=>setCost({...cost,[k]:e.target.value||null})}/></label>)}</div>
      <button type="button" onClick={event=>saveSection(event,[],cost)}>Save dated costs</button>
      {data.costs.map(c=><p key={c.id}>{c.effective_on} · Day {fmt(c.sickness,"agency_spend")} · Departure {fmt(c.departure,"agency_spend")} · Hour {fmt(c.overtime,"agency_spend")}</p>)}
      </fieldset>
    </details>
  </div>
}
function History({rows,correct}){
  return <div className={css.scroll} tabIndex={0} aria-label="Measurement history"><table><thead><tr>{["Measure","Period","Measured","Value","Source","Revision"].map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={r.id||i}><td>{label(r.measure)}</td><td>{dates([r.period_start,r.period_end])}</td><td>{r.measured_on}</td><td>{fmt(r.amount,r.measure)}</td><td>{r.source} {r.reason}</td><td>{r.replaced_at?"Superseded":correct&&<button type="button" onClick={()=>correct(r)}>Correct</button>}</td></tr>)}</tbody></table></div>
}
function Trend({data,markers,selected:key}){
  const rows=data.rows.filter(r=>!r.replaced_at&&r.measure===key).sort((a,b)=>a.period_end.localeCompare(b.period_end));
  const max=Math.max(1,...rows.map(r=>r.amount));
  return <details open><summary>Historical trend and milestones</summary>
    <p>Each bar is one recorded period. Compare like durations. Missing periods have no bar.</p>
    <div className={css.scroll}>{[...rows.map(r=>({...r,date:r.period_end})),...markers].sort((a,b)=>a.date.localeCompare(b.date)).map((r,i)=>r.title?
      <strong key={i} className={css.marker}>{r.date} · {r.title}</strong>:
      <div className={css.bar} key={i}><span>{dates([r.period_start,r.period_end])}</span><span style={{width:r.amount/max*100+"%",background:"#537368",height:10,borderRadius:12}}/><b>{fmt(r.amount,key)}</b></div>)}</div>
  </details>
}
function Cell({item,k}){
  return <td>{fmt(item.value,k)}<small>{item.date?(item.complete?"As of ":"Earlier snapshot ")+item.date:
    item.complete?item.basis||"Complete":item.covered?item.covered+" days · partial":item.split?"Crosses boundary":"Missing"}</small></td>
}
function Comparison({data,onRange}){
  const [kind,setKind]=useState("month"),[anchor,setAnchor]=useState(fictional?data.rows.map(r=>r.period_end).sort().at(-1)||today():shift(windowFor("month",today())[0],-1));
  const [custom,setCustom]=useState(()=>around(anchor,30).flat()),[marker,setMarker]=useState(""),[span,setSpan]=useState("3m");
  const markers=[...(data.context||[]).filter(x=>validDate(x?.date)&&typeof x?.title==="string"),...(data.adoption?[{title:"Root adoption",date:data.adoption}]:[]),...data.events.flatMap(e=>[
    {title:"Planned · "+e.title,date:e.planned},{title:e.status+" · "+e.title,date:e.date},{title:"Review · "+e.title,date:e.review}
  ].filter(m=>m.date))];
  const events=markers.filter(m=>!m.title.startsWith("Planned ·")&&!m.title.startsWith("Review ·"));
  const end=validDate(anchor)?windowFor(kind,anchor,data.financial||4):null;
  const pair=validDate(marker)?around(marker,span):kind==="custom"?[custom.slice(0,2),custom.slice(2)]:end?[preceding(end,kind,data.financial||4),end]:null;
  const valid=pair&&pair.flat().every(validDate)&&pair.every(([a,b])=>a<=b)&&pair[0][1]<pair[1][0];
  const signature=valid?pair.flat().join(","):"";
  useEffect(()=>{onRange?.(signature?signature.split(","):null)},[signature,onRange]);
  const result=valid?performance(data,...pair):null;
  const [cost,setCost]=useState("sickness_days"),[selected,pick]=useState("sickness_days");
  const estimate=result?.estimates[cost];
  return <>
    {onRange&&<p>Ask Root uses the selected dates for your next question or new Voice session in this tab.</p>}
    <div className={css.grid}>
      <label>Comparison basis<select value={marker} onChange={e=>setMarker(e.target.value)}><option value="">Reporting periods</option>{events.map((m,i)=><option key={i} value={m.date}>{m.title} · {m.date}</option>)}</select></label>
      {marker?<label>Each side of milestone<select value={span} onChange={e=>setSpan(e.target.value.endsWith("m")?e.target.value:+e.target.value)}>{[1,3,6,12].map(n=><option value={n+"m"} key={n}>{n} full {n===1?"month":"months"}</option>)}{[7,28,30,90,180,365].map(n=><option value={n} key={n}>{n} days</option>)}</select></label>:
      <><Frequency value={kind} change={setKind} compare/>{kind==="custom"?["Earlier start","Earlier end","Later start","Later end"].map((l,i)=><DateField key={l} label={l} value={custom[i]} change={v=>setCustom(custom.map((x,j)=>i===j?v:x))}/>):<DateField label={kind==="rolling"?"Ending on":"Period containing"} value={anchor} change={setAnchor}/>}</>}
    </div>
    {!result?<p>Choose two ordered, non-overlapping periods.</p>:<>
      <p>{marker&&typeof span==="string"?"Whole months only. A partial milestone month is omitted. ":""}{dates(pair[0])} ({result.before.length} days) compared with {dates(pair[1])} ({result.after.length} days).</p>
      <div className={css.cards}>{keys.map(k=><button type="button" aria-pressed={k===selected} key={k} onClick={()=>pick(k)}><span>{label(k)}</span><strong>{fmt(result.after.items[k].value,k)}</strong><span>{result.after.items[k].complete?"Later period":result.after.items[k].value==null?"Missing":"Partial / earlier"}</span></button>)}</div>
      <p className={css.reading} aria-live="polite">{interpret(result,selected)}</p>
      <Trend data={data} markers={markers} selected={selected}/>
      <div className={css.scroll} tabIndex={0} aria-label="Scrollable business comparison"><table className={css.comparison}><thead><tr><th>Measure</th><th>Latest recorded · all dates</th><th>Earlier</th><th>Later</th><th>Observed change</th><th>Per 100 staff / 30 days</th></tr></thead>
      <tbody>{[...keys,"turnover"].map(k=>{
        const latest=result.latest[k],change=result.changes[k],a=result.before.items[k],b=result.after.items[k];
        return <tr key={k}><th>{label(k)}</th><td>{fmt(latest?.value,k)}<small>{latest&&"To "+latest.end+" · recorded "+latest.date}</small></td>
          <Cell k={k} item={a}/><Cell k={k} item={b}/>
          <td>{change?fmt(change.difference,k==="turnover"?"":k)+(k==="turnover"?" pp":""):"—"}<small>{change?.percent!=null?fmt(change.percent,"turnover"):""}</small></td>
          <td>{a.per100Per30Days!=null||b.per100Per30Days!=null?fmt(a.per100Per30Days,k)+" → "+fmt(b.per100Per30Days,k):"—"}</td></tr>
      })}</tbody></table></div>
      <p>— means unavailable. The latest value retains its original date. Recorded totals exclude periods crossing a boundary. Partial coverage is never extrapolated. Vacancies show the last snapshot. Turnover uses departures divided by the time-weighted average workforce. A reported percentage is used only for an exact period without a calculated rate. For unequal periods compare the adjusted figures.</p>
      <details><summary>Estimated financial impact</summary>
      <label>Choose one cost driver<select value={cost} onChange={e=>setCost(e.target.value)}>{["sickness_days","departures","overtime_hours"].map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
      <p>{estimate?fmt(estimate.gbp,"agency_spend")+" estimated reduction (negative means increased cost), using "+fmt(estimate.price,"agency_spend")+" per unit from "+estimate.effective+" for both periods.":"Requires complete periods of equal days or whole months and an employer cost effective by the later start date."}</p>
      <p>Agency expenditure is recorded separately. Drivers may overlap. Do not add these estimates together.</p></details>
    </>}

    <p>These are observed changes. Other factors may have contributed.</p>
  </>
}
export function Connections(){
  const [linked,set]=useState(true);
  return <><p className="sectionLabel">Connected systems</p>
    {fictional?<><h2>Simulated HR connection · fictional</h2>
    <p>{linked?"Connected · Daily read-only import":"Disconnected · history retained"} · Last simulated success {today()} · HR owns sickness, workforce and departures. Agency costs and initiatives can come from other sources.</p>
    <button className="copyButton" type="button" onClick={()=>set(!linked)}>{linked?"Disconnect simulation":"Reconnect simulation"}</button>
    <p>This example resets when you leave. No external system is contacted.</p></>:<><h2>No live connections enabled</h2><p>Combine exports from your HR or payroll software with manual updates below. Only upload aggregate organisation figures.</p></>}
  </>
}
export default function BusinessPerformance({org,onRange,onAsk,locked=false,refresh,full=false,executive=false}){
  const [choice,choose]=useState(""),[metric,selectMetric]=useState("sickness_days");
  const [loaded,setData]=useState(null),[message,report]=useState("");
  const data=loaded?.org===org?loaded:null;
  const pref="root.performance.range."+(fictional?"demo":org);
  useEffect(()=>{
    let current=true;
    if(org)readPeriods(supabase,org).then(d=>{if(current){setData({...d,org});report("")}}).catch(e=>{if(current){setData(null);report(e.message)}});
    return ()=>{current=false};
  },[org,refresh]);
  useEffect(()=>{
    if(onRange&&org)try{onRange(JSON.parse(sessionStorage.getItem(pref)))}catch{onRange(null)}
  },[pref,onRange,org]);
  const remember=useCallback(range=>{try{if(range)sessionStorage.setItem(pref,JSON.stringify(range));else sessionStorage.removeItem(pref)}catch{}},[pref]);
  if(!org)return null;
  if(!full){
    const options=[
      ...(data?.events||[]).filter(e=>!e.status||["delivered","partially_delivered"].includes(e.status)).map(e=>({...e,kind:"Intervention"})),
      ...(data?.context||[]).filter(e=>e.kind==="initiative"),
      ...(data?.adoption?[{kind:"Adoption",title:"Root",date:data.adoption}]:[])
    ].filter(e=>validDate(e.date)&&e.date<=today());
    const identify=e=>JSON.stringify([e.kind,e.date,e.title]);
    const milestone=options.find(e=>identify(e)===choice);
    const pair=milestone?around(milestone.date,"3m"):null;
    const result=pair&&performance(data,...pair);
    return <aside className={css.panel}><a href="/business-performance"><strong>Business Performance &amp; Impact →</strong></a>
    {message&&<p>{message}</p>}
    {options.length>0&&<details><summary>Compare a delivery, initiative or Root adoption</summary>
      <div className={css.grid}><label>Milestone <select value={milestone?choice:""} onChange={e=>choose(e.target.value)}>
        <option value="">Select a dated milestone</option>
        {options.map((e,i)=><option key={i} value={identify(e)}>{e.kind} · {e.date} · {e.title}</option>)}
      </select></label>
      <label>Measure <select value={metric} onChange={e=>selectMetric(e.target.value)}>
        {[...keys,"turnover"].map(k=><option key={k} value={k}>{label(k)}</option>)}
      </select></label></div>
      {result&&<p><strong>{milestone.title}</strong> · {dates(pair[0])} compared with {dates(pair[1])}. {interpret(result,metric)} Initiative dates may reflect when they were recorded. Timing alone does not establish cause.</p>}
    {result&&onAsk&&<button type="button" disabled={locked} onClick={()=>{
        const range={measure:metric,kind:milestone.kind,date:milestone.date,title:milestone.title};
        onRange(range);
        onAsk(`Compare ${label(metric)} before and after ${milestone.title} (${milestone.date}): ${dates(pair[0])} versus ${dates(pair[1])}. What changed, what remains uncertain and what should we examine next?`);
      }}>Ask Root about this comparison</button>}
      {result&&locked&&onAsk&&<p>Finish the current conversation or request before choosing another comparison.</p>}
    </details>}
    {executive&&data?.context?.length>0&&<details>
      <summary>Organisation Learning · events and initiatives</summary>
      <p>Manual entries use review dates. Imported dates may describe earlier events. Choose a milestone in Business Performance to compare recorded periods. Only a separately recorded intervention with a target and delivery date can support an outcome review.</p>
      {data.context.filter(x=>validDate(x?.date)&&typeof x.title==="string").sort((a,b)=>b.date.localeCompare(a.date)).map((x,i)=><p key={i}>{x.date} · {x.kind} · {x.title}</p>)}
      <p>Timing alone does not establish cause.</p>
    </details>}
    {onRange&&<small>Choose “Ask Root about this comparison” to prepare a question and set the context for your next conversation.</small>}</aside>
  }
  return <section className={css.panel}>
    {fictional&&<p>Illustrative employer data only · simulated HR connection.</p>}
    <p role="status">{message||(!data?"Loading business history…":"")}</p>
    {data&&<>
      <Comparison data={data} onRange={remember}/>
      {Object.keys(data.legacy||{}).length>0&&<details><summary>Earlier review figures without reporting periods</summary>
        <p>Excluded from totals. Historical turnover units are unconfirmed.</p>
        {Object.entries(data.legacy).map(([k,r])=><p key={k}>{label(k)} · {fmt(r.value,k==="turnover"?"":k)} · {r.date}</p>)}
      </details>}
    </>}
  </section>
}
function interpret(result,k){
 const change=result.changes[k];
 if(!change)return label(k)+": insufficient comparable coverage.";
 const n=change.normalised;
 if(n)return label(k)+" per 100 staff per 30 days "+(n.difference===0?"held steady":(n.difference>0?"rose":"fell")+" by "+fmt(Math.abs(n.difference),k))+". Other factors may have contributed.";
 return label(k)+" moved from "+fmt(result.before.items[k].value,k)+" to "+fmt(result.after.items[k].value,k)+". Check period length and workforce coverage before drawing conclusions.";
}