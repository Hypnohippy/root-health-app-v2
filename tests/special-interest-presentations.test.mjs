import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const live=readFileSync(new URL("../app/presentation-support/page.js",import.meta.url),"utf8");
const special=readFileSync(new URL("../app/special-interest-presentations/page.js",import.meta.url),"utf8");
const engine=readFileSync(new URL("../lib/rootOrganisationEngine.js",import.meta.url),"utf8");
test("original Root recommendation and privacy gate remain intact",()=>{
 assert.match(engine,/const privacyMinimum = 5;/);
 assert.match(engine,/const releasedInitiative =/);
 assert.match(live,/snapshot\.initiative/);
 assert.match(live,/recommendation\.key !== "baseline-participation"/);
 assert.match(live,/buildOpsBrief/);
 assert.match(live,/Request Workshop Proposal/);
});
test("live intervention page has two distinct routes without removing recommendation form",()=>{
 assert.match(live,/Root Recommended/);
 assert.match(live,/Special Interest Presentations/);
 assert.match(live,/href="\/special-interest-presentations"/);
 assert.match(live,/id="root-recommendation"/);
});
test("special interest does not require wellbeing baseline or generate a fake recommendation",()=>{
 assert.match(special,/getRootIdentity/);
 assert.match(special,/organisation_admin/);
 assert.match(special,/employer-special-interest/);
 assert.match(special,/NOT A ROOT DATA-LED RECOMMENDATION/);
 assert.match(special,/not a Root workforce-data recommendation/);
 assert.doesNotMatch(special,/wellbeing_assessments|buildOrganisationSnapshot|baselineCompleted/);
});
test("Ops handoff has explicit distinctions and accepts only a complete request",()=>{
 for(const term of ["roothealthops.com/api/proposal-requests","contact_name:contactName.trim()","contact_email:email.trim()","client_organisation:organisation.name","workshop_title:requestedTitle","measurement_requirements","source:\"root-health-v2-special-interest\""]) assert.ok(special.includes(term),term);
 assert.match(special,/if\(!organisation\?\.id \|\| busy \|\| sent\)return/);
});
test("HR duties warning for safeguarding-related topics and no fabricated measured outcomes",()=>{
 assert.match(special,/bullying\|harassment\|accessibility/);
 assert.match(special,/must never replace a fair investigation/);
 assert.match(special,/No anonymous workforce wellbeing findings are claimed/);
});
