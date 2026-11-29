import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { safeEvidence } from "../lib/organisationInterventionProposal.js";

const page = await readFile(new URL("../app/presentation-support/page.js", import.meta.url), "utf8");
const sample = (key,title,participants=18)=>({
 baselineCompleted:participants,
 initiative:{
  key, title:"Example initiative", reason:"Because workforce evidence changed",
  introduction:"Organisation support",expectedOutcome:"Improve pressure awareness",
  workshopTitle:title,workshopDescription:"Relevant session",reportFocus:"Pressure",
 },
 primaryConcern:"Workplace Pressure", recommendedFocus:"Manager awareness",
 confidenceLabel:"Developing", confidenceReasons:["At least five distinct baseline participants"],
 metricResults:[{key:"stress_score",label:"Stress",current:4,start:6},{key:"personal_secret",label:"Secret",current:99}],
});
test("Workshop changes with the engine output instead of being fixed to Recovery",()=>{
 const a=safeEvidence(sample("workplace-pressure","Pressure & Performance Workshop"),"org-1","2026-11-29T15:00:00Z");
 const b=safeEvidence(sample("sleep-recovery","Sleep, Energy & Recovery Workshop"),"org-1","2026-11-29T15:00:00Z");
 assert.equal(a.initiative.workshopTitle,"Pressure & Performance Workshop");
 assert.equal(b.initiative.workshopTitle,"Sleep, Energy & Recovery Workshop");
 assert.equal(a.evidence.primaryConcern,"Workplace Pressure");
 assert.equal(a.evidence.metrics.length,1);
 assert.equal(JSON.stringify(a).includes("personal_secret"),false);
 assert.equal(a.evidence.verification,"source-supplied; independent Ops verification pending");
});
test("No targeted workshop is offered below five baselines or for baseline-only",()=>{
 assert.equal(safeEvidence(sample("stress-resilience","Practical Stress & Resilience Workshop",4),"org-1","2026-11-29T15:00:00Z").eligible,false);
 assert.equal(safeEvidence(sample("baseline-participation","No targeted workshop recommended yet"),"org-1","2026-11-29T15:00:00Z").eligible,false);
});
test("Real proposal page passes title and frozen evidence, rather than a hard-coded workshop",()=>{
 assert.match(page,/workshop_title: recommendation\.initiative\.workshopTitle/);
 assert.match(page,/initiative: recommendation\.initiative\.title/);
 assert.match(page,/evidence_brief: recommendation\.evidence/);
 assert.match(page,/recommendation_observed_at: recommendation\.evidence\.observedAt/);
 assert.match(page,/!recommendation\?\.eligible/);
 assert.match(page,/if \(recommendation\.fictional === true\)/);
 assert.doesNotMatch(page,/workshop_title: "Recovery & Resilience Workshop"/);
});
