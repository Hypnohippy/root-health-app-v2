import test from "node:test";
import assert from "node:assert/strict";
import {buildOrganisationSnapshot} from '../lib/rootOrganisationEngine.js';
import {WATCH_PRIORITIES,buildOrganisationPriorityFocus} from '../lib/rootOrganisationPriorities.js';
import {BUSINESS_EVENT_OPTIONS as events,INITIATIVE_OPTIONS as initiatives} from '../lib/learningCategories.js';
import {evaluateInterventionOutcome,outcomeContract} from '../lib/organisationInterventionOutcomes.js';
import {buildHRRealtimeSession} from '../lib/hrRealtimeSession.js';
import {recordRows,performance,around,evidenceText} from '../lib/businessPeriods.js';
const employer={id:"training",name:"Fictional only",workforce_size:10};
const review={review_date:"2025-02-01",created_at:"2025-02-01",business_events:events,initiatives,watch_items:[...WATCH_PRIORITIES,"Other: shift swaps"],business_event_notes:"Fictional launch",initiative_notes:"Pilot group"};
function scenario(score,n=6){
 const members=Array.from({length:n},(_,i)=>({organisation_id:employer.id,id:"m"+i,profile_key:"f"+i,role:"employee",activated_at:"2024-01-01",user_id:"u"+i}));
 const assessments=members.flatMap((m,i)=>[5,score].map((v,j)=>({id:i+"-"+j,assessment_type:j?"checkin":"baseline",created_at:j?"2025-02-18":"2025-01-20",organisation_id:m.organisation_id,profile_key:m.profile_key,stress_score:v,burnout_score:5,sleep_score:5,recovery_score:5,focus_score:10-v,narrative:"PRIVATE_CANARY"})));
 const input={organisation:employer,organisationContext:{workforce:{organisationId:employer.id}},organisationReviews:[review],members,assessments};
 const snapshot=buildOrganisationSnapshot(input);
 const action={id:"exercise",title:"Manager training",type:"intervention",status:"completed",created_at:"2025-01-01",start_date:"2025-01-30",completed_date:"2025-02-01",review_date:"2025-03-01",success_measure:outcomeContract("stress_score")};
 const outcome=evaluateInterventionOutcome({action,assessments,memberProfileKeys:members.map(m=>m.profile_key)});
 return {input,snapshot,outcome};
}
const windows=around("2025-02-01","1m");
const periods={rows:windows.flatMap((w,i)=>recordRows({headcount:100,departures:2-i,agency_spend:500-100*i,sickness_days:3+i},...w)),context:[...events.map(title=>({title,date:"2025-02-01",kind:"event"})),...initiatives.map(title=>({title,date:"2025-02-01",kind:"initiative"}))]};

test("all 43 inputs are represented without elevating context into evidence",()=>{
 const {input}=scenario(3);
 const s=buildOrganisationSnapshot({...input,periods});
 const focus=buildOrganisationPriorityFocus({selected:review.watch_items,periods,metricResults:s.metricResults,baselineSuppressed:false});
 assert.deepEqual([events.length,initiatives.length,WATCH_PRIORITIES.length],[10,10,20]);
 assert.deepEqual(focus.map(x=>x.label),review.watch_items);
 assert.equal(focus.filter(x=>x.availability==="measured").length,5);
 assert.equal(focus.filter(x=>x.availability==="recorded_context").length,3);
 assert.equal(focus.filter(x=>x.availability==="awaiting_context").length,2);
 assert.equal(focus.filter(x=>x.availability==="awaiting_evidence").length,11);
 assert.match(focus.find(x=>x.label==="Retention").detail,/decreased/);
 assert.match(focus.find(x=>x.label==="Agency spend").detail,/decreased/);
 assert.match(focus.find(x=>x.label==="Sickness absence").detail,/increased/);
 const prompt=buildHRRealtimeSession(input).instructions;
 for(const label of [...events,...initiatives,...review.watch_items,review.business_event_notes,review.initiative_notes])assert.ok(prompt.includes(label),label);
 assert.ok(!prompt.includes("PRIVATE_CANARY"));
 const context=evidenceText(periods,windows.flat());
 for(const title of [...events,...initiatives])assert.ok(context.includes(title));
 const amended=buildOrganisationSnapshot({...input,organisationReviews:[review,{...review,review_date:"2025-04-01",watch_items:[]}]});
 assert.equal(amended.priorityFocus.length,0);
 assert.equal(amended.organisationLearning.previousReview.watch_items.length,21);
});
for(const [score,n,status,word] of [[3,6,"encouraging_improvement","fell"],[7,6,"deterioration_observed","rose"],[5,6,"no_clear_improvement","No clear movement"],[7,4,"inconclusive","No trend"]]){
 test("fictional manager training · "+status,()=>{
   const {snapshot,outcome,input}=scenario(score,n);
   assert.equal(outcome.status,status);
   const stress=snapshot.priorityFocus.find(x=>x.label==="Stress");
   assert.ok(stress.detail.includes(word),stress.detail);
   if(n<5){assert.equal(outcome.after,null);assert.equal(stress.availability,"awaiting_evidence")}
   const control=buildOrganisationSnapshot({...input,organisationReviews:[]});
   assert.equal(control.initiative.title,snapshot.initiative.title);
 });
}

import {optionalMeasures} from "../lib/checkInPriorities.js";
import {buildOrganisationModelEvidence} from "../lib/organisationModelEvidence.js";
test("eleven optional targets use anonymous matched answers across reporting and review",()=>{
 const {input}=scenario(5,5);
 const answers=n=>Object.fromEntries(optionalMeasures.map(m=>[m.key,n]));
 for(const row of input.assessments)row.optional_scores=answers(row.assessment_type==="baseline"?0:8);
 const snap=buildOrganisationSnapshot(input);
 const model=buildOrganisationModelEvidence(input);
 assert.equal(model.optionalDifficulties.length,11);
 assert.deepEqual(snap.optionalResults,model.optionalDifficulties);
 const prompt=buildHRRealtimeSession(input).instructions;
 for(const m of optionalMeasures){
   const item=snap.priorityFocus.find(p=>p.label===m.priority);
   assert.equal(item.availability,"measured");
   assert.ok(item.detail.includes(m.action));
   assert.ok(prompt.includes(m.key));
   const action={type:"intervention",status:"completed",start_date:"2025-01-30",completed_date:"2025-02-01",review_date:"2025-03-01",success_measure:outcomeContract(m.key)};
   const result=evaluateInterventionOutcome({action,assessments:input.assessments,memberProfileKeys:input.members.map(m=>m.profile_key)});
   assert.equal(result.change,8);
 }
 assert.match(snap.priorityFocus.find(p=>p.label==="Productivity").detail,/Actual productivity requires employer/);
 assert.equal(snap.priorityFocus.find(p=>p.label==="Customer satisfaction").availability,"awaiting_context");
 input.assessments[0].optional_scores=answers("na");
 assert.ok(buildOrganisationSnapshot(input).optionalResults.every(m=>m.change===null));
 input.assessments[1].optional_scores=null;
 assert.deepEqual(buildOrganisationSnapshot(input).optionalResults,[]);
 assert.deepEqual(buildOrganisationModelEvidence(input).optionalDifficulties,[]);
});
test("older baselines stay missing and two later responses establish a trend",()=>{
 const {input}=scenario(5,5);
 for(const row of [...input.assessments].filter(r=>r.assessment_type==="checkin")){
   row.optional_scores={workload_difficulty:7};
   input.assessments.push({...row,id:row.id+"later",created_at:"2025-03-20",optional_scores:{workload_difficulty:0}});
 }
 const [metric]=buildOrganisationSnapshot(input).optionalResults;
 assert.equal(metric.current,0);
 assert.equal(metric.change,-7);
});
