import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const at = path => readFile(new URL("../"+path,import.meta.url),"utf8");
const [api,ui,wrapper,migration]=await Promise.all([
 "app/api/introducer/workplace-actions/route.js",
 "components/IntroducerWorkplaceActions.js",
 "app/introducer/workplace-overview/page.js",
 "supabase/migrations/20261129144000_introducer_ask_root_demo_actions.sql",
].map(at));
test("Only a verified named introducer can access a grant-scoped fake action history",()=>{
 assert.match(api,/isIntroducerDeployment\(process\.env\)/);
 assert.match(api,/authorizeProfessionalIntroducer\(\{ request \}\)/);
 assert.match(api,/\.eq\("grant_id",access\.grant\.id\)\.eq\("user_id",access\.userId\)\.eq\("organisation_id",access\.grant\.demoOrganisationId\)/);
 assert.match(api,/grant_id:access\.grant\.id,user_id:access\.userId,organisation_id:access\.grant\.demoOrganisationId/);
 assert.match(migration,/enable row level security/);
 assert.match(migration,/revoke all .* from public,anon,authenticated/);
 assert.match(migration,/grant select,insert,update .* to service_role/);
});
test("No unauthorised real proposal, billing or employer action writes",()=>{
 assert.doesNotMatch(api,/proposal-requests|stripe|formspree|\.from\("organisation_actions"\)/);
 assert.doesNotMatch(api,/NEXT_PUBLIC_OPENAI|api\.openai\.com/);
 assert.match(api,/confirmed!==true/);
 assert.match(api,/validatedDraft\(body\.action\)/);
});
test("Evidence PDF re-reads only privacy-protected synthetic snapshot",()=>{
 assert.match(api,/handleOrganisationInsights\(new Request/);
 assert.match(api,/data\.organisationId !== access\.grant\.demoOrganisationId/);
 assert.match(api,/s\.baselineSuppressed !== false/);
 assert.match(api,/s\.outcomeSuppressed !== false/);
 assert.match(api,/renderCorporateDocument/);
 assert.match(api,/USER-EDITED NARRATIVE - NOT VERIFIED FACTS/);
 assert.doesNotMatch(api,/\.from\("wellbeing_assessments"\)|\.from\("journal_entries"\)|\.from\("organisation_members"\)/);
});
test("Production-equivalent action controls are interactive, with human review",()=>{
 for(const control of ["Save as Action / Initiative","Protected evidence PDF","Create Document Draft","Current Actions &amp; Initiatives"]){
  assert.ok(ui.includes(control));
 }
 assert.match(ui,/checked=\{confirmed\}/);
 assert.match(ui,/action\.status/);
 assert.match(ui,/await authorisedCall\("GET"\)/);
 assert.match(ui,/await authorisedCall\("POST",body\)/);
 assert.match(wrapper,/IntroducerWorkplaceActions/);
 assert.ok(wrapper.includes('answer={conversation[conversation.length-1]?.role==="assistant" ? conversation[conversation.length-1].content : ""}'));
});
