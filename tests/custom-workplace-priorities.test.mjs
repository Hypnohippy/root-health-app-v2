import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { WATCH_PRIORITIES, normaliseWatchPriorities, buildOrganisationPriorityFocus } from "../lib/rootOrganisationPriorities.js";
const page=readFileSync(new URL("../app/organisation-learning/page.js",import.meta.url),"utf8");
const proposal=readFileSync(new URL("../app/presentation-support/page.js",import.meta.url),"utf8");
test("live workplace priorities include uncommon challenges",()=>{
 for(const option of ["Workplace bullying and harassment","Workload and time pressure","Family and caring pressures","Financial pressure","Accessibility and adjustments","Organisational change"]){
  assert.ok(WATCH_PRIORITIES.includes(option));
  assert.ok(page.includes(option));
 }
});
test("free-text HR concern is bounded, deduplicated and never classed as measured evidence",()=>{
 const items=normaliseWatchPriorities(["Stress","Other:   unusual shift pattern  ","Other:   unusual shift pattern  ","other-unverified"]);
 assert.deepEqual(items,["Stress","Other: unusual shift pattern"]);
 const output=buildOrganisationPriorityFocus({selected:items,metricResults:[{key:"stress_score",current:7}],baselineSuppressed:false});
 assert.equal(output[1].source,"employer_reported");
 assert.equal(output[1].availability,"awaiting_context");
 assert.match(output[1].detail,/not a diagnosed or measured cause/);
 assert.equal(normaliseWatchPriorities(["Other: a"] ).length,0);
 assert.equal(normaliseWatchPriorities(["Other: "+"x".repeat(300)])[0].length,127);
});
test("custom concerns are persisted in existing HR watch items and make their way to the Ops brief",()=>{
 assert.match(page,/Other workplace concern \(optional\)/);
 assert.match(page,/setSelectedWatchItems\(current=>/);
 assert.match(page,/watch_items: selectedWatchItems/);
 assert.match(proposal,/priorityFocus/);
 assert.match(proposal,/ANONYMOUS OBSERVATION PRIORITIES:/);
 assert.match(proposal,/\.map\(\(item\) => item\.label\)/);
 assert.match(proposal,/notes:\s*\[opsNotes/);
});
