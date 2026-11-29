import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const preview=await readFile(new URL("../app/introducer/workplace-overview/page.js",import.meta.url),"utf8");
const live=await readFile(new URL("../app/organisations/pricing/page.js",import.meta.url),"utf8");
test("Pricing preview has exactly the live published membership tiers",()=>{
 for(const amount of ["£695","£1,295","£2,495","£4,495","£6,000"]){
  assert.ok(live.includes(amount), "live missing "+amount);
  assert.ok(preview.includes(amount), "demo missing "+amount);
 }
 for(const band of ["Up to 50 employees","51–150 employees","151–500 employees","501–1,000 employees","More than 1,000 employees"]){
  assert.ok(live.includes(band));
  assert.ok(preview.includes(band));
 }
 assert.match(preview,/value=\{workforceBand\} onChange=/);
});
test("Intervention uses only protected fictional aggregates, not raw employer rows",()=>{
 assert.match(preview,/loadInterventionEvidence\(identity\.introducerDemo\.organisationId\)/);
 assert.match(preview,/\/api\/organisation\/insights\?organisationId=/);
 assert.match(preview,/result\.organisationId !== organisationId/);
 assert.match(preview,/fictionalEvidence\?\.snapshot\?\.recommendedFocus/);
 assert.match(preview,/setInterventionPrepared\(true\)/);
 assert.match(preview,/navigator\.clipboard\.writeText\(interventionBrief\)/);
 assert.match(preview,/Status: Demonstration preview only; not submitted, booked or delivered/);
 assert.doesNotMatch(preview,/roothealthops\.com\/api\/proposal-requests/);
 assert.doesNotMatch(preview,/formspree\.io/);
});
test("Both interactions remain behind existing verified demo view",()=>{
 assert.match(preview,/getRootIdentity\(\)/);
 assert.match(preview,/identity\?\.introducerDemo\?\.enabled === true/);
 assert.match(preview,/section === "interventions"/);
 assert.match(preview,/section === "pricing"/);
});
