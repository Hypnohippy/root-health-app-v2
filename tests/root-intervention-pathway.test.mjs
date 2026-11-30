import test from "node:test";
import assert from "node:assert/strict";
import { decideInterventionPathway } from "../lib/rootInterventionPathway.js";
const initiative = { key: "stress-resilience", workshopTitle: "Practical Stress & Resilience Workshop" };
const priority = (label) => ({label, source: "employer_reported", availability:"awaiting_context"});
test("no baseline never permits a targeted workshop even with concerning HR observations", () => {
 const result=decideInterventionPathway({initiative, priorities:[priority("Workplace bullying and harassment")],baselineSuppressed:true});
 assert.equal(result.kind,"gather-evidence"); assert.equal(result.workshopAppropriate,false);
 assert.equal(result.workshopTitle,null);
});
test("reported bullying with measured stress routes to organisational action first", () => {
 const result=decideInterventionPathway({initiative,priorities:[priority("Workplace bullying and harassment")],baselineSuppressed:false});
 assert.equal(result.kind,"organisational-first");assert.equal(result.workshopAppropriate,false);
 assert.match(result.rationale,/do not establish/i);
});
test("accessibility is not handled with a resilience workshop", () => {
 const result=decideInterventionPathway({initiative,priorities:[priority("Accessibility and adjustments")],baselineSuppressed:false});
 assert.equal(result.kind,"organisational-first");
});
test("workload plus burnout needs organisational and wellbeing action", () => {
 const result=decideInterventionPathway({initiative:{key:"burnout-prevention",workshopTitle:"Recognising & Preventing Burnout"},priorities:[priority("Workload and time pressure")],baselineSuppressed:false});
 assert.equal(result.kind,"combined-response");assert.equal(result.workshopAppropriate,true);
});
test("family and caring pressure is context, never a proven cause", () => {
 const result=decideInterventionPathway({initiative,priorities:[priority("Family and caring pressures")],baselineSuppressed:false});
 assert.equal(result.kind,"combined-response");assert.match(result.rationale,/hypothesis/i);
});
test("measured recovery concern alone follows the evidence-led workshop route", () => {
 const result=decideInterventionPathway({initiative:{key:"recovery-reset",workshopTitle:"Recovery & Resilience Workshop"},priorities:[],baselineSuppressed:false});
 assert.equal(result.kind,"targeted-workshop");assert.equal(result.workshopTitle,"Recovery & Resilience Workshop");
});
test("employee metrics disguised as HR context do not trigger organisational review", () => {
 const result=decideInterventionPathway({initiative,priorities:[{label:"Workplace bullying and harassment",source:"anonymous_workforce"}],baselineSuppressed:false});
 assert.equal(result.kind,"targeted-workshop");
});
test("custom concerns remain visible but are not automatically classified", () => {
 const result=decideInterventionPathway({initiative,priorities:[priority("Other: difficult shift handovers")],baselineSuppressed:false});
 assert.equal(result.kind,"combined-response");assert.equal(result.reviewRequired,true);assert.deepEqual(result.employerConcerns,["Other: difficult shift handovers"]);
});
