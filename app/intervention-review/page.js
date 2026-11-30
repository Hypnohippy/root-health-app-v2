"use client";
import { useMemo, useState } from "react";
import Nav from "../../components/Nav";
import RootAtmosphere from "../../components/RootAtmosphere";
import { evaluateInterventionOutcome, outcomeContract } from "../../lib/organisationInterventionOutcomes";

const scenarios=[
  {id:"improving",label:"Encouraging recovery",before:6.2,after:4.8,count:8},
  {id:"stable",label:"No clear movement",before:6.2,after:6.1,count:8},
  {id:"worsening",label:"Deterioration observed",before:6.2,after:7,count:8},
  {id:"small",label:"Insufficient evidence",before:6.2,after:4.8,count:3},
];
const labels={encouraging_improvement:"Encouraging improvement",no_clear_improvement:"No clear improvement",deterioration_observed:"Deterioration observed",inconclusive:"Inconclusive"};
function syntheticEvidence(scenario){
  const members=Array.from({length:scenario.count},(_,i)=>`fictional-person-${i}`);
  const assessments=members.flatMap(profile_key=>[
    {profile_key,created_at:"2026-03-08T10:00:00Z",recovery_score:scenario.before},
    {profile_key,created_at:"2026-04-09T10:00:00Z",recovery_score:scenario.after},
  ]);
  const action={id:"fictional-workshop",type:"intervention",title:"Recovery & Resilience Workshop",status:"in_review",start_date:"2026-02-28",completed_date:"2026-03-15",review_date:"2026-04-15",success_measure:outcomeContract("recovery_score"),created_at:"2026-02-25T10:00:00Z"};
  return evaluateInterventionOutcome({action,assessments,memberProfileKeys:members,now:new Date("2026-05-01T00:00:00Z")});
}
export default function DemoInterventionReviewPage(){
 const [selected,setSelected]=useState("improving");
 const [format,setFormat]=useState("online");
 const [provider,setProvider]=useState("company");
 const [deliveryStatus,setDeliveryStatus]=useState("delivered");
 const [attendance,setAttendance]=useState("38");
 const [coverage,setCoverage]=useState("full");
 const [reflection,setReflection]=useState("");
 const [showReflection,setShowReflection]=useState(false);
 const scenario=scenarios.find(item=>item.id===selected)||scenarios[0];
 const result=useMemo(()=>syntheticEvidence(scenario),[scenario]);
 const displayed=deliveryStatus==="not_delivered"?{...result,status:"inconclusive",count:null,
   summary:"No session was delivered, so Root cannot score an intervention outcome."}:result;
 return <RootAtmosphere type="coach"><Nav/><main className="shell">
  <a className="back" href="/org-insights">← Workplace Dashboard</a>
  <section className="hero"><p className="eyebrow">Root Health · Fictional Northstar Studio</p>
  <h1>Intervention Review</h1>
  <p>Explore how Root could interpret an intervention's outcome using ordinary anonymous check-ins, without adding another employee questionnaire.</p>
  <strong className="guard">Fictional demonstration — nothing is saved or sent</strong>
  </section>
  <section className="card"><h2>Fictional delivery confirmation</h2>
   <p className="muted">Try the details HR would record after any workshop. Online, in person and company-led delivery all feed the same Root evaluation process.</p>
   <div className="demoFields">
     <label>Delivery method<select value={format} onChange={event=>setFormat(event.target.value)}><option value="online">Online</option><option value="in_person">In person</option></select></label>
     <label>Delivered by<select value={provider} onChange={event=>setProvider(event.target.value)}><option value="company">Company's own team</option><option value="root_or_external">Root Health / external presenter</option></select></label>
     <label>Delivery status<select value={deliveryStatus} onChange={event=>setDeliveryStatus(event.target.value)}><option value="delivered">Delivered</option><option value="partially_delivered">Partially delivered</option><option value="not_delivered">Not delivered</option></select></label>
     {deliveryStatus!=="not_delivered"?<>
       <label>Fictional attendance<input type="number" min="0" max="100000" value={attendance} onChange={event=>setAttendance(event.target.value)}/></label>
       <label>Material covered<select value={coverage} onChange={event=>setCoverage(event.target.value)}><option value="full">Fully covered</option><option value="partial">Partially covered</option><option value="not_confirmed">Not confirmed</option></select></label>
     </>:null}
   </div>
   <p className="muted">Preview: {deliveryStatus.replaceAll("_"," ")} {format==="online"?"online":"in person"} by {provider==="company"?"the company":"an external presenter"}{deliveryStatus!=="not_delivered"?` · ${attendance||"0"} fictional attendees · ${coverage.replaceAll("_"," ")} material coverage`:""}. Refresh restores this illustrative form.</p>
  </section>
  <section className="card"><h2>Recovery & Resilience Workshop</h2>
   <p className="muted">Primary outcome registered before delivery: recovery difficulty. Fictional workshop completed 15 March 2026; review 15 April 2026.</p>
   <label className="scenario">Try a fictional evidence scenario<select value={selected} onChange={event=>setSelected(event.target.value)}>{scenarios.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
   <div className="status">{labels[displayed.status]}</div>
   {displayed.count!==null?<div className="metrics"><div><small>Before</small><strong>{displayed.before}/10</strong></div><div><small>After</small><strong>{displayed.after}/10</strong></div><div><small>Change</small><strong>{displayed.change>0?"+":""}{displayed.change}</strong></div><div><small>Paired responses</small><strong>{displayed.count}</strong></div></div>:null}
   <p>{displayed.summary}</p><p className="muted">{displayed.comparison}</p>
   <p className="muted">Root measures outcome movement and evidence sufficiency separately from attendance and delivery. A promising change is not proof the workshop caused it.</p>
  </section>
  <section className="card">
   <h2>Optional employee reflection</h2>
   <p className="muted">In the real workplace app, this question appears only after a normal check-in when an eligible intervention was delivered 7–60 days earlier. Employees can decline without affecting their check-in.</p>
   <button type="button" className="demoButton" onClick={()=>setShowReflection(value=>!value)}>{showReflection?"Hide example":"Preview the one-touch question"}</button>
   {showReflection?<div className="reflection">
     <p>Have you put anything from the recent Recovery & Resilience Workshop into practice?</p>
     <div className="options">{[["used","Yes, I've used something"],["not_yet","Not yet, but I may"],["not_useful","It wasn't useful for me"],["did_not_attend","I didn't attend"],["skip","Skip"]].map(([value,label])=><button type="button" key={value} className={reflection===value?"selected":""} onClick={()=>setReflection(value)}>{label}</button>)}</div>
     {reflection?<p className="muted">Fictional selection: {reflection==="skip"?"Skipped":reflection.replaceAll("_"," ")}. Nothing was submitted or saved.</p>:null}
     <p className="muted">The employer sees only privacy-qualified aggregate responses, never individual answers.</p>
   </div>:null}
  </section>
  <section className="card"><h2>What happens in a real organisation?</h2>
   <p>HR records the intended outcome before delivery and confirms the actual completion date. Root then looks for at least five eligible paired check-ins within the prespecified observation periods.</p>
   <p>No employee names, individual results or tiny-cohort averages appear in the organisation review. If the evidence is insufficient, Root reports <strong>inconclusive</strong>.</p>
  </section>
  <style jsx>{`
    .shell{max-width:1020px;margin:auto;padding:115px 22px 70px;min-height:100vh;color:#254338}.back{display:inline-block;margin-bottom:16px;color:#23483a;font-weight:750;text-decoration:none}
    .hero,.card{border-radius:26px;padding:30px;margin-bottom:18px;border:1px solid #dce5d8;background:rgba(255,255,255,.82);box-shadow:0 12px 40px rgba(30,55,40,.06)}.hero{background:linear-gradient(115deg,#eef6ef,#faf7ee)}
    .hero h1{font:500 clamp(38px,6vw,57px)/1.1 Georgia,serif;margin:10px 0}.hero p,.card p{line-height:1.6}.eyebrow{text-transform:uppercase;letter-spacing:.13em;font-weight:850;font-size:11px;color:#6a7a69}
    .guard{display:inline-block;background:#e4efe5;border-radius:20px;padding:9px 14px;font-size:12px;margin:12px 0}.card h2{font:500 27px Georgia,serif;margin:4px 0 15px}
    .scenario{display:grid;gap:8px;max-width:460px;margin:20px 0;font-weight:750;font-size:13px}.scenario select{border:1px solid #afc8b3;border-radius:12px;padding:13px;background:#fff;color:#254338;font:inherit}
    .status{display:inline-block;border-radius:30px;background:#e4eee3;padding:11px 16px;font-weight:800;margin:10px 0}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:15px 0}.metrics div{background:#e8f2e8;border-radius:13px;padding:15px}.metrics small{display:block;color:#657665}.metrics strong{font-size:23px}
    .demoFields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin:18px 0}.demoFields label{display:grid;gap:6px;font-size:13px;font-weight:750}.demoFields input,.demoFields select{border:1px solid #afc8b3;border-radius:12px;padding:12px;background:#fff;color:#254338;font:inherit}.demoButton,.options button{border:1px solid #b6cabb;border-radius:999px;background:#295240;color:white;padding:11px 15px;cursor:pointer;font-weight:750}.reflection{background:#edf5ed;border-radius:16px;padding:20px;margin-top:16px}.options{display:flex;flex-wrap:wrap;gap:8px}.options button.selected{background:#1b3529;outline:2px solid #76a181}.muted{color:#647467;font-size:14px}@media(max-width:620px){.demoFields{grid-template-columns:1fr}.hero,.card{padding:19px}.metrics{grid-template-columns:repeat(2,1fr)}}
  `}</style>
 </main></RootAtmosphere>;
}
