import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const review=read("app/intervention-review/page.js");
const proposal=read("app/presentation-support/page.js");
const evaluator=read("lib/organisationInterventionOutcomes.js");

test("baseline-only recommendation cannot be treated as a named workshop",()=>{
 assert.match(proposal,/canRequestWorkshop \? \(/);
 assert.match(proposal,/has not established a targeted workshop yet/);
 assert.match(review,/no targeted workshop recommended yet/);
 assert.match(review,/Enter the name of a real, agreed intervention/);
});
test("live review makes employer concerns and primary outcome different explicit concepts",()=>{
 assert.match(review,/Workplace concern · HR context/);
 assert.match(review,/Primary measure · Root evidence/);
 assert.match(review,/href="\/organisation-learning"/);
 assert.match(review,/Agreed intervention name/);
 assert.match(review,/Primary wellbeing measure \(for later comparison\)/);
 assert.match(review,/Select a measurable outcome/);
 assert.match(review,/Object\.hasOwn\(INTERVENTION_TARGETS,draft\.target\)/);
 assert.match(review,/target:""/);
});
test("existing six measurable check-in outcomes and privacy gates remain unchanged",()=>{
 for(const key of ["stress_score","burnout_score","sleep_score","recovery_score","mood_score","focus_score"])
   assert.match(evaluator,new RegExp(key));
 assert.match(review,/outcomeContract\(draft\.target\)/);
 assert.match(evaluator,/MIN_PRIVATE_COHORT = 5/);
 assert.match(evaluator,/Change cannot be attributed to this intervention/);
});
