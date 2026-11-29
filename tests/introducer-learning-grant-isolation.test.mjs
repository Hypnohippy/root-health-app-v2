import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
const api=await readFile(new URL("../app/api/introducer/organisation-learning/route.js",import.meta.url),"utf8");
const insights=await readFile(new URL("../lib/organisationInsightsServer.js",import.meta.url),"utf8");
test("Introducers sharing one fictional employer never read each other's business reviews",()=>{
 assert.match(api,/\.eq\("organisation_id", access\.grant\.demoOrganisationId\)\s*\.eq\("created_by", access\.userId\)/);
 assert.match(api,/organisation_id: access\.grant\.demoOrganisationId/);
 assert.match(api,/created_by: access\.userId/);
 assert.match(insights,/introducerMode\s*\? latestOrganisationReviews\(admin, organisationId\)\.eq\("created_by", user\.id\)\s*: latestOrganisationReviews\(admin, organisationId\)/);
 assert.match(insights,/organisationReviews: reviews/);
 assert.match(insights,/protectOrganisationSnapshot\(snapshot/);
});
test("Normal Root reports retain existing organisation-wide business reviews",()=>{
 assert.match(insights,/: latestOrganisationReviews\(admin, organisationId\)/);
});
