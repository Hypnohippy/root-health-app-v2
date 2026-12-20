"use client";
import {useEffect,useState} from "react";
import {useRoot} from "../../context/RootContext";
import Nav from "../../components/Nav";
import RootAtmosphere from "../../components/RootAtmosphere";
import BusinessPerformance from "../../components/BusinessPerformance";
import css from "../../components/BusinessPerformance.module.css";
import {loadAuthorisedOrganisationReport} from "../../lib/authorisedOrganisationReporting";
async function load(org){
 const {snapshot}=await loadAuthorisedOrganisationReport(org);
 if(snapshot.baselineSuppressed||snapshot.outcomeSuppressed)return [];
 return (snapshot.metricResults||[]).filter(m=>Number.isFinite(m.start)&&Number.isFinite(m.current));
}
function Wellbeing({org}){
 const [metrics,set]=useState(null);
 useEffect(()=>{
   let current=true;
   load(org).then(items=>{if(current)set(items)}).catch(()=>{if(current)set([])});
   return ()=>{current=false}
 },[org]);
 return <section className={css.panel}><h2>Workforce wellbeing</h2>
 <p>Protected organisation averages · baseline → latest check-in. These groups have their own measurement dates, independent of the comparison above.</p>
 {metrics===null?"Loading…":metrics.length?metrics.map(({key,label,start,current})=><p key={key}>{label||key} · {start} → {current}</p>):"No eligible comparison available. Minimum group sizes apply."}</section>
}
export default function Impact(){
 const {identity,canUseWorkplace,loading}=useRoot();
 const active=identity?.workplace?.activeOrganisation;
 const org=canUseWorkplace&&active?.organisation_id;
 return <RootAtmosphere type="coach"><Nav/><main style={{maxWidth:1100,margin:"auto",padding:"115px 16px 60px"}}>
 <header className={css.panel}><a href="/org-insights">← Workplace Dashboard</a>
 <h1>Business Performance &amp; Impact</h1>
 {org&&<a href="/organisation-learning">Update figures in Organisation Learning →</a>}</header>
 {loading?null:org?<><BusinessPerformance key={org} org={org} full/><Wellbeing key={"well-"+org} org={org}/></>:<p>Choose an eligible Workplace organisation.</p>}
 </main></RootAtmosphere>
}
