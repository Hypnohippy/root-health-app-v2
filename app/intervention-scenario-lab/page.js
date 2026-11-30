"use client";
import { useState } from "react";
import { decideInterventionPathway } from "../../lib/rootInterventionPathway";
const scenarios = [
 {id:"baseline",label:"Insufficient employee evidence",initiative:{key:"baseline-participation",workshopTitle:"No targeted workshop recommended yet"},concerns:["Workplace bullying and harassment"],suppressed:true},
 {id:"bullying",label:"Bullying reported, stress elevated",initiative:{key:"stress-resilience",workshopTitle:"Practical Stress & Resilience Workshop"},concerns:["Workplace bullying and harassment"],suppressed:false},
 {id:"workload",label:"Burnout elevated, workload reported",initiative:{key:"burnout-prevention",workshopTitle:"Recognising & Preventing Burnout"},concerns:["Workload and time pressure"],suppressed:false},
 {id:"family",label:"Stress elevated, caring pressures reported",initiative:{key:"stress-resilience",workshopTitle:"Practical Stress & Resilience Workshop"},concerns:["Family and caring pressures"],suppressed:false},
 {id:"adjustments",label:"Focus difficulty, accessibility concern",initiative:{key:"focus-recovery",workshopTitle:"Focus, Overload & Cognitive Recovery"},concerns:["Accessibility and adjustments"],suppressed:false},
 {id:"recovery",label:"Recovery difficulty, no HR concern",initiative:{key:"recovery-reset",workshopTitle:"Recovery & Resilience Workshop"},concerns:[],suppressed:false},
];
export default function InterventionScenarioPreview() {
 const [selected,setSelected]=useState("baseline");
 const scenario=scenarios.find((item)=>item.id===selected)||scenarios[0];
 const pathway=decideInterventionPathway({
  initiative:scenario.initiative, baselineSuppressed:scenario.suppressed,
  priorities:scenario.concerns.map((label)=>({label,source:"employer_reported",availability:"awaiting_context"}))
 });
 return <main style={{minHeight:"100vh",background:"#f3efe7",padding:"clamp(20px,5vw,56px)",fontFamily:"Arial,sans-serif",color:"#20342c"}}>
 <section style={{maxWidth:820,margin:"auto",background:"white",padding:"clamp(22px,5vw,44px)",borderRadius:24,boxShadow:"0 20px 70px #0001"}}>
 <p style={{fontWeight:800,letterSpacing:2,color:"#496e60"}}>ROOT HEALTH · SYNTHETIC SCENARIO LAB</p>
 <h1>Test intervention decisions without employee data</h1>
 <p><strong>Simulation only.</strong> These examples are invented to test decision rules; they do not represent any workplace, diagnosis, employee, or live recommendation. No data is saved or submitted.</p>
 <label htmlFor="scenario" style={{display:"block",fontWeight:700,marginTop:24,marginBottom:8}}>Choose a scenario</label>
 <select id="scenario" value={selected} onChange={(e)=>setSelected(e.target.value)} style={{width:"100%",padding:14,borderRadius:12,fontSize:16}}>
 {scenarios.map((item)=><option key={item.id} value={item.id}>{item.label}</option>)}
 </select>
 <section style={{border:"1px solid #d5e0d9",padding:20,borderRadius:16,marginTop:24}}>
 <h2>Inputs</h2><p><strong>Simulated evidence:</strong> {scenario.suppressed?"Below anonymous baseline threshold":scenario.initiative.key.replaceAll("-"," ")}</p>
 <p><strong>HR-reported concerns:</strong> {scenario.concerns.join(", ")||"None supplied"}</p>
 </section>
 <section style={{border:"1px solid #d5e0d9",padding:20,borderRadius:16,marginTop:18}}>
 <h2>Root decision: {pathway.title}</h2><p><strong>Pathway:</strong> {pathway.kind}</p><p>{pathway.rationale}</p>
 <p><strong>Organisational action:</strong> {pathway.organisationalAction}</p>
 <p><strong>Workshop:</strong> {pathway.workshopAppropriate?pathway.workshopTitle:"Not automatically recommended"}</p>
 <p><strong>HR review required:</strong> {pathway.reviewRequired?"Yes":"Routine approval"}</p>
 </section>
 <p style={{marginTop:24,fontSize:13}}>Protected real-world reporting thresholds are unchanged. This demonstration uses the same decision function called by the live organisation snapshot.</p>
 </section></main>;
}
