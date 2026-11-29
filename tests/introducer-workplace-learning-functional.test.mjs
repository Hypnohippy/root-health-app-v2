import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const api=await readFile(new URL("../app/api/introducer/organisation-learning/route.js",import.meta.url),"utf8");
const ui=await readFile(new URL("../app/introducer/workplace-overview/page.js",import.meta.url),"utf8");
const snapshots=await readFile(new URL("../lib/organisationInsightsServer.js",import.meta.url),"utf8");
test("Fictional employer learning edits require verified introducer grant",()=>{
 assert.match(api,/isIntroducerDeployment\(process\.env\)/);
 assert.match(api,/authorizeProfessionalIntroducer\(\{ request \}\)/);
 assert.match(api,/\.eq\("organisation_id", access\.grant\.demoOrganisationId\)/);
 assert.match(api,/organisation_id: access\.grant\.demoOrganisationId/);
 assert.match(api,/created_by: access\.userId/);
 assert.doesNotMatch(api,/req(?:uest)?\.body\.organisation_id/);
 assert.doesNotMatch(api,/stripe|proposal-requests|formspree|sendEmail|workforce-invitations/);
});
test("Review is append-only, bounded and connected to existing insights",()=>{
 assert.match(api,/\.insert\(\{/);
 assert.match(api,/Buffer\.byteLength\(raw, "utf8"\) > 8192/);
 assert.match(api,/!Number\.isFinite\(number\)/);
 assert.match(api,/number > 100000000/);
 assert.match(api,/\.order\("created_at", \{ ascending: false \}\)\.limit\(12\)/);
 assert.match(snapshots,/latestOrganisationReviews\(admin, organisationId\)/);
 assert.match(snapshots,/organisationReviews: reviews/);
});
test("Functional demo form saves and displays previous fictional entries",()=>{
 assert.match(ui,/onSubmit=\{saveLearning\}/);
 assert.match(ui,/fetch\("\/api\/introducer\/organisation-learning"/);
 assert.match(ui,/await loadLearning\(\)/);
 assert.match(ui,/learningHistory\.map/);
 assert.match(ui,/section === "organisation-learning"/);
});
