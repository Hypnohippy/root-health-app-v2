import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { evaluateInterventionOutcome, outcomeContract, readOutcomeContract } from "../lib/organisationInterventionOutcomes.js";

const action=(overrides={})=>({id:"workshop-1",type:"intervention",title:"Recovery Workshop",status:"in_review",completed_date:"2026-03-15",review_date:"2026-04-15",success_measure:outcomeContract("recovery_score"),...overrides});
const members=Array.from({length:7},(_,i)=>`employee-${i}`);
const assessments=(n,pre=6.2,post=4.8)=>members.slice(0,n).flatMap((profile_key,i)=>[
  {organisation_id:"test-org",profile_key,created_at:"2026-03-08T10:00:00Z",recovery_score:pre,stress_score:8},
  {organisation_id:"test-org",profile_key,created_at:"2026-04-09T10:00:00Z",recovery_score:post,stress_score:8},
]);
const observe=(opts={})=>evaluateInterventionOutcome({action:action(opts.action),assessments:opts.assessments||assessments(7),memberProfileKeys:opts.members||members,now:new Date("2026-05-10T00:00:00Z")});

test("primary outcome contract must be exactly whitelisted",()=>{
 assert.equal(readOutcomeContract(outcomeContract("recovery_score")),"recovery_score");
 assert.throws(()=>outcomeContract("employee_name"));
 assert.equal(readOutcomeContract("Recovery went down"),null);
});
test("adequate paired evidence yields descriptive encouraging change, never efficacy",()=>{
 const r=observe();assert.equal(r.status,"encouraging_improvement");assert.equal(r.count,7);
 assert.equal(r.before,6.2);assert.equal(r.after,4.8);assert.equal(r.change,-1.4);
 assert.match(r.comparison,/cannot be attributed/);
 assert.equal(r.confidence,"observational");
});
test("four paired employees yields no released average, count or trend",()=>{
 const r=observe({assessments:assessments(4)});
 assert.equal(r.status,"inconclusive");
 for(const key of ["count","before","after","change"]) assert.equal(r[key],null);
});
test("a fifth baseline-only person does not unlock four-person follow-up data",()=>{
 const rows=assessments(4);
 rows.push({profile_key:members[4],created_at:"2026-03-06T09:00:00Z",recovery_score:6});
 const r=observe({assessments:rows});assert.equal(r.status,"inconclusive");
});
test("a worsening score is not called a failed treatment or proven harm",()=>{
 const r=observe({assessments:assessments(7,4.1,5.3)});
 assert.equal(r.status,"deterioration_observed");
 assert.match(r.summary,/Investigate context/);
});
test("tiny stable movements don't become false wins",()=>{
 const r=observe({assessments:assessments(7,6,5.8)});
 assert.equal(r.status,"no_clear_improvement");
});
test("missing completion, cancelled, pending review and absent contract are inconclusive",()=>{
 for(const a of [{completed_date:null},{status:"cancelled"},{review_date:"2026-12-01"},{success_measure:"help everyone"}]){
  const r=observe({action:a});assert.equal(r.status,"inconclusive");
 }
});
test("retrospectively chosen outcome is not presented as prespecified",()=>{
  const r=observe({action:{start_date:"2026-03-01",created_at:"2026-03-10T00:00:00Z"}});
  assert.equal(r.status,"inconclusive");
  assert.match(r.summary,/registered after/);
});
test("data outside actual pre- and post-delivery windows is not used",()=>{
 const rows=assessments(7).map(row=>({...row,created_at:row.created_at.startsWith("2026-03")?"2026-01-08T10:00:00Z":"2026-05-08T10:00:00Z"}));
 assert.equal(observe({assessments:rows}).status,"inconclusive");
});
test("unrecognised people cannot contribute to an organisational review",()=>{
 assert.equal(observe({members:["outsider"]}).status,"inconclusive");
});
test("source and API preserve authorisation boundaries and only release aggregates",()=>{
 const api=readFileSync(new URL("../app/api/organisation/intervention-reviews/route.js",import.meta.url),"utf8");
 const page=readFileSync(new URL("../app/intervention-review/page.js",import.meta.url),"utf8");
 assert.match(api,/requireHRCoachOrganisationAccess/);
 assert.match(api,/eq\("organisation_id",access\.organisationId\)/);
 assert.match(api,/length>=10000/);
 assert.doesNotMatch(api,/assessments:assessments|profile_key:\s*.*Response\.json/);
 assert.match(page,/Confirm workshop delivery/);
 assert.match(page,/Confirm and save record/);
 assert.match(page,/no score was fabricated/);
 const proposal=readFileSync(new URL("../app/presentation-support/page.js",import.meta.url),"utf8");
 assert.match(proposal,/Plan intervention outcome review/);
 assert.match(proposal,/suggested_title/);
 assert.match(page,/suggestedTitle\.slice\(0,200\)/);
});
