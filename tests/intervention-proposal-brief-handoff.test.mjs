import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page=readFileSync(new URL("../app/presentation-support/page.js",import.meta.url),"utf8");
const review=readFileSync(new URL("../app/intervention-review/page.js",import.meta.url),"utf8");
test("workshop proposal carries an intervention name, trace label and root's verified reason and intended outcome",()=>{
 for(const marker of [
  "intervention_name: recommendation.workshopTitle",
  "intervention_reference: proposalReference",
  "workshop_title: recommendation.workshopTitle",
  "recommendation_reason: recommendation.reason",
  "recommendation_description: recommendation.workshopDescription",
  "expected_outcome: recommendation.expectedOutcome",
  "desired_outcomes: recommendation.expectedOutcome",
  "priority_summary:",
  "measurement_requirements:",
 ]) assert.ok(page.includes(marker),marker);
});
test("Ops handoff supplies its existing notes based Solution Brief with evidence boundaries",()=>{
 assert.match(page,/const preparedBrief = buildOpsBrief\(\)/);
 assert.match(page,/notes: preparedBrief/);
 assert.match(page,/RECOMMENDED INTERVENTION:/);
 assert.match(page,/ROOT REASON:/);
 assert.match(page,/INTENDED OUTCOME:/);
 assert.match(page,/CURRENT OBSERVATION PRIORITIES:/);
 assert.match(page,/PROPOSAL REFERENCE:/);
 assert.match(page,/Do not invent workforce statistics/);
 assert.match(page,/Workshop feedback is separate evidence/);
 assert.match(page,/HR ADDITIONAL NOTES:/);
});
test("protected employee data is not added to Ops intake and outcome review remains independent",()=>{
 const outgoing=page.slice(page.indexOf('body: JSON.stringify({'),page.indexOf('const result = await response.json()'));
 assert.doesNotMatch(outgoing,/assessments: assessments|members: members|profile_key:|email: m\\.email/);
 assert.match(review,/Record intervention|Confirm and save record/);
 assert.match(review,/Confirm and save delivery/);
});
