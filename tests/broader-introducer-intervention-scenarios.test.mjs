import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildFictionalInterventionScenario, INTERVENTION_SCENARIOS } from "../lib/introducerInterventionShowcase.js";

test("fictional dropdown offers materially broader workplace circumstances",()=>{
 for(const key of ["recovery","stress","sleep","mood","burnout","workload","bullying","family","change","management","isolation","focus","financial","physical"]) {
  assert.ok(INTERVENTION_SCENARIOS[key],key);
 }
 assert.ok(Object.keys(INTERVENTION_SCENARIOS).length>=14);
});
test("every scenario uses the actual privacy eligible organisation recommendation engine",()=>{
 for(const key of Object.keys(INTERVENTION_SCENARIOS)){
  const result=buildFictionalInterventionScenario(key);
  assert.equal(result.privacy.baselineParticipants,18,key);
  assert.equal(result.privacy.matchedParticipants,15,key);
  assert.ok(result.privacy.minimum<=15);
  assert.ok(result.initiative?.workshopTitle,key);
  assert.ok(result.initiative?.reason,key);
 }
});
test("contextual scenarios are not falsely presented as measured causes",()=>{
 for(const key of ["bullying","family","management","financial","physical","workload","change","isolation"]){
  const scenario=INTERVENTION_SCENARIOS[key];
  assert.ok(scenario.reportedContext,key);
  assert.match(scenario.description,/HR|reported|context|circumstances|organisation/i,key);
 }
 const page=readFileSync(new URL("../components/IntroducerInterventionShowcase.js",import.meta.url),"utf8");
 assert.match(page,/Context requiring HR evidence/);
 assert.match(page,/not from verification of this circumstance/);
 assert.match(page,/Serious workplace concerns may require immediate safeguarding/);
 assert.match(page,/current wellbeing recommendation, not a bespoke diagnosis/);
 assert.match(page,/scenario.reportedContext/);
 assert.doesNotMatch(page,/fetch\(|\.insert\(|\.rpc\(/);
});
